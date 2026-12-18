import { createSeedDatabase } from "@/lib/store";
import { createOrder, confirmPickup, expireDueOrders, verifyOrderQr, cancelOrder, availableForProduct, getOrderQrPayload, buildOrderView, OrderError } from "@/lib/orders";
import { deductStockFifo, getReservedByBatch } from "@/lib/retail-logic";

function assert(c: any, m: string) { if (!c) { console.error("FAIL:", m); process.exitCode = 1; } else console.log("ok  :", m); }
const bq = (db:any,id:string)=>db.batches.find((b:any)=>b.id===id).quantity;
const fresh = () => createSeedDatabase();
const L = (productId: string, quantity: number) => ({ type: "item" as const, productId, quantity });
const cust = { customerName: "Asha", customerPhone: "9876543210" };

// T1 basic: prod_1 has 20(exp +2d) + 30(+75d)=50
{
  const db = fresh();
  const r = createOrder(db, { ...cust, lines: [L("prod_1", 4)] });
  assert(r.reservations.length===1 && r.reservations[0].batchId==="batch_1a" && r.reservations[0].reservedQuantity===4, "T1 4 reserved from earliest batch");
  assert(bq(db,"batch_1a")===20, "T1 physical stock unchanged");
  assert(availableForProduct(db,"prod_1")===46, "T1 available 46");
  assert(r.qrToken.length>20 && r.order.qrTokenHash!==r.qrToken, "T1 QR token generated, hash stored");
  assert(new Date(r.order.expiresAt).getTime()-new Date(r.order.createdAt).getTime()===7200000, "T1 2h deadline");
}
// T2 FEFO across batches: 25 -> 20 from A, 5 from B
{
  const db = fresh();
  const r = createOrder(db, { ...cust, lines: [L("prod_1", 25)] });
  const m = Object.fromEntries(r.reservations.map(x=>[x.batchId,x.reservedQuantity]));
  assert(m.batch_1a===20 && m.batch_1b===5, "T2 FEFO split 20/5 "+JSON.stringify(m));
}
// expired batch never reserved (prod_7: old expired 4, new 10)
{
  const db = fresh();
  let err: any; try { createOrder(db,{...cust,lines:[L("prod_7",11)]}); } catch(e){err=e}
  assert(err instanceof OrderError && err.code==="INSUFFICIENT_STOCK", "expired batch excluded (11>10 rejected)");
  const r = createOrder(db,{...cust,lines:[L("prod_7",10)]});
  assert(r.reservations.every(x=>x.batchId==="batch_7b"), "only valid batch reserved");
}
// insufficient & atomic multi-product
{
  const db = fresh();
  let err: any; try { createOrder(db,{...cust,lines:[L("prod_1",5), L("prod_4",8)]}); } catch(e){err=e}
  assert(err?.code==="INSUFFICIENT_STOCK" && (db.reservations||[]).length===0 && (db.orders||[]).length===0, "multi-product order rejected atomically (prod_4 has 7)");
  const r = createOrder(db,{...cust,lines:[L("prod_1",5), L("prod_4",7)]});
  assert(r.items.length===2 && availableForProduct(db,"prod_4")===0, "multi-product ok, prod_4 fully reserved => 0 available");
}
// T5 concurrent last units
{
  const db = fresh();
  createOrder(db,{...cust,lines:[L("prod_4",4)]});
  let err: any; try { createOrder(db,{...cust,lines:[L("prod_4",4)]}); } catch(e){err=e}
  assert(err?.code==="INSUFFICIENT_STOCK", "T5 second order for 4 of remaining 3 rejected");
  const total=[...getReservedByBatch(db).values()].reduce((a,b)=>a+b,0);
  assert(total===4, "T5 reserved never exceeds stock");
}
// counter sale cannot take reserved
{
  const db = fresh();
  createOrder(db,{...cust,lines:[L("prod_4",5)]});
  let err:any; try { deductStockFifo(db,[{productId:"prod_4",quantity:3}],{source:"manual"}); } catch(e){err=e}
  assert(!!err, "counter sale blocked from reserved units: "+err?.message);
  deductStockFifo(db,[{productId:"prod_4",quantity:2}],{source:"manual"});
  assert(bq(db,"batch_4a")===5, "counter sale of free units works");
}
// T3 pickup, T6 duplicate
{
  const db = fresh();
  const r = createOrder(db,{...cust,lines:[L("prod_1",25)]});
  let e1:any; try{ verifyOrderQr(db,r.order.id,"x".repeat(30)); }catch(e){e1=e}
  assert(e1?.code==="INVALID_QR", "tampered token rejected");
  verifyOrderQr(db,r.order.id,r.qrToken);
  const p = JSON.parse(getOrderQrPayload(r.order));
  assert(p.token===r.qrToken && p.type==="RETAIL_IQ_CUSTOMER_ORDER" && !JSON.stringify(p).includes("Asha"), "payload has no PII");
  const a = confirmPickup(db,r.order.id,r.qrToken,"UPI");
  assert(a.order.status==="COMPLETED" && bq(db,"batch_1a")===0 && bq(db,"batch_1b")===25, "T3 stock deducted per batch");
  assert(db.sales.filter(s=>s.orderId===r.order.id).length===1, "T3 one sale");
  assert(db.movements.some(m=>m.reason===`Customer order pickup - ${r.order.id}` && m.movementType==="OUT_SALE"), "T3 movement recorded");
  assert([...getReservedByBatch(db).values()].length===0, "T3 reservations released");
  const b = confirmPickup(db,r.order.id,r.qrToken);
  assert(b.alreadyCompleted && db.sales.filter(s=>s.orderId===r.order.id).length===1 && bq(db,"batch_1b")===25, "T6 duplicate confirm idempotent");
  let e2:any; try{ verifyOrderQr(db,r.order.id,r.qrToken);}catch(e){e2=e}
  assert(e2?.code==="ALREADY_COLLECTED", "completed QR cannot be reused");
  let e3:any; try{ cancelOrder(db,a.order,"x"); }catch(e){e3=e}
  assert(e3?.code==="INVALID_TRANSITION", "COMPLETED->CANCELLED blocked");
}
// T4 expiry, race
{
  const db = fresh();
  const t0 = new Date();
  const r = createOrder(db,{...cust,lines:[L("prod_1",4)]}, t0);
  const later = new Date(t0.getTime()+2*3600*1000+1000);
  assert(expireDueOrders(db, new Date(t0.getTime()+3600*1000))===0, "not expired at 1h");
  // pickup attempt after deadline: expiry wins
  let e:any; try{ confirmPickup(db,r.order.id,r.qrToken,"Cash",later);}catch(x){e=x}
  assert(e?.code==="ORDER_EXPIRED" && db.sales.length===4, "T4 pickup after deadline -> expired, no sale");
  const o = db.orders![0];
  assert(o.status==="EXPIRED" && o.expiredAt && o.qrTokenInvalidatedAt, "T4 status EXPIRED + timestamps");
  assert(availableForProduct(db,"prod_1")===50 && bq(db,"batch_1a")===20, "T4 available restored, physical unchanged");
  assert(expireDueOrders(db,later)===0, "T4 scheduler idempotent");
  let e2:any; try{ verifyOrderQr(db,r.order.id,r.qrToken,later);}catch(x){e2=x}
  assert(e2?.code==="ORDER_EXPIRED", "T4 expired QR invalid");
}
// cancel
{
  const db = fresh();
  const r = createOrder(db,{...cust,lines:[L("prod_1",4)]});
  cancelOrder(db,r.order,"Cancelled by customer");
  assert(availableForProduct(db,"prod_1")===50 && r.order.status==="CANCELLED", "cancel releases");
  let e:any; try{ confirmPickup(db,r.order.id,r.qrToken);}catch(x){e=x}
  assert(e?.code==="ORDER_CANCELLED", "cancelled QR cannot be used");
}
// combos
{
  const db = fresh();
  db.combos=[{id:"c1",name:"Tea+Biscuit",items:[{productId:"prod_1",productName:"x",quantity:2,unitPrice:10},{productId:"prod_6",productName:"y",quantity:1,unitPrice:142}],regularTotal:162,comboPrice:150,savings:12,isActive:true,createdAt:""}];
  const r = createOrder(db,{...cust,lines:[{type:"combo",comboId:"c1",quantity:2}]});
  assert(Math.abs(r.order.totalAmount-300)<0.5 && r.order.totalItems===6, "combo x2 total ~300: "+r.order.totalAmount);
}
// batch expiring today still valid; view blockers when batch expired after reserve
{
  const db = fresh();
  const r = createOrder(db,{...cust,lines:[L("prod_1",4)]});
  db.batches.find(b=>b.id==="batch_1a")!.expiryDate="2000-01-01";
  const v = buildOrderView(db,r.order);
  assert(!v.canConfirm && v.blockers.length>0, "expired batch blocks pickup: "+v.blockers[0]);
  db.batches.find(b=>b.id==="batch_1a")!.expiryDate=new Date().toISOString().slice(0,10);
  db.batches.find(b=>b.id==="batch_1a")!.quantity=2;
  assert(!buildOrderView(db,r.order).canConfirm, "physical < reserved blocks pickup");
}
