"use client";

export interface MayaTaskStep {
  id: string;
  label: string;
  status: "pending" | "running" | "done" | "error" | "awaiting_approval";
  detail?: string;
}

export interface MayaPendingApproval {
  id: string;
  toolName: string;
  args: Record<string, unknown>;
  summary: string;
  warning?: string;
  toolCallId?: string;
}

export interface MayaAuditEntry {
  timestamp: string;
  tool: string;
  target?: string;
  status: "ok" | "blocked" | "error";
  detail: string;
}

export interface PageRouterAdapter {
  push: (href: string) => void;
  back: () => void;
  forward: () => void;
}

const AUDIT_KEY = "retailiq-maya-audit";

export function logMayaAudit(entry: Omit<MayaAuditEntry, "timestamp">) {
  if (typeof window === "undefined") return;
  const full: MayaAuditEntry = {
    timestamp: new Date().toISOString(),
    ...entry,
  };
  try {
    const raw = window.sessionStorage.getItem(AUDIT_KEY);
    const list: MayaAuditEntry[] = raw ? JSON.parse(raw) : [];
    list.unshift(full);
    window.sessionStorage.setItem(AUDIT_KEY, JSON.stringify(list.slice(0, 60)));
  } catch {
    // Ignore storage errors
  }
}

export function getMayaAuditLog(): MayaAuditEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(AUDIT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

const ROUTE_ALIASES: Array<{ route: string; label: string; patterns: RegExp[] }> = [
  {
    route: "/dashboard",
    label: "Dashboard",
    patterns: [/\bdashboard\b/, /\bhome\b/, /\boverview\b/, /\bmain\s+page\b/],
  },
  {
    route: "/inventory",
    label: "My Inventory",
    patterns: [/\binventory\b/, /\bstock\b/, /\bproducts?\b/, /\bbatches?\b/, /\bcatalog\b/],
  },
  {
    route: "/bills-sales",
    label: "Bills & Sales",
    patterns: [/\bbills?\b/, /\bsales?\b/, /\bcounter\s+sale\b/, /\bpos\b/, /\brecord\s+sale\b/, /\bcheckout\b/],
  },
  {
    route: "/expiry-alerts",
    label: "Expiry Alerts",
    patterns: [/\bexpir/, /\bshelf\s*life\b/, /\bnear\s+expiry\b/],
  },
  {
    route: "/smart-suggestions",
    label: "Smart Suggestions",
    patterns: [/\bsmart\s+suggestion/, /\bsuggestion/, /\bcombo/, /\bclearance\b/, /\bstock\s+rescue\b/, /\bforecast/],
  },
  {
    route: "/promotions",
    label: "Promotions",
    patterns: [/\bpromotion/, /\bcampaign/, /\bposter/, /\bfestival\b/, /\bmarketing\b/, /\boffer/],
  },
  {
    route: "/reports",
    label: "Reports & Analytics",
    patterns: [/\breport/, /\banalytic/, /\bprofit/, /\bloss\b/, /\bp\s*&\s*l\b/, /\bsupplier/],
  },
  {
    route: "/settings",
    label: "Settings",
    patterns: [/\bsetting/, /\bprofile\b/, /\baccount\b/, /\bconfig/],
  },
  {
    route: "/qr-scanner",
    label: "QR Scanner",
    patterns: [/\bqr\b/, /\bscanner\b/, /\bbarcode\b/],
  },
  {
    route: "/voice-entry",
    label: "Voice Entry",
    patterns: [/\bvoice\s+entry\b/, /\bdictat/],
  },
  {
    route: "/store",
    label: "Customer Storefront",
    patterns: [/\bstorefront\b/, /\bcustomer\s+store\b/, /\bcustomer\s+portal\b/],
  },
];

export function resolveRoute(destination: string): { route: string; label: string } | null {
  const clean = destination.trim().toLowerCase();
  if (clean.startsWith("/")) {
    const exact = ROUTE_ALIASES.find((r) => r.route === clean);
    return exact ? { route: exact.route, label: exact.label } : { route: clean, label: clean };
  }
  for (const entry of ROUTE_ALIASES) {
    if (entry.patterns.some((re) => re.test(clean))) {
      return { route: entry.route, label: entry.label };
    }
  }
  return null;
}

function isInsideMaya(el: Element): boolean {
  return Boolean(el.closest("[data-maya-ui='true']"));
}

function isVisible(el: Element): boolean {
  if (isInsideMaya(el)) return false;
  const html = el as HTMLElement;
  const style = window.getComputedStyle(html);
  if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
    return false;
  }
  const rect = html.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function getElementLabel(el: Element): string {
  const aria = el.getAttribute("aria-label")?.trim();
  if (aria) return aria;
  const id = el.getAttribute("id");
  if (id) {
    const lbl = document.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (lbl?.textContent?.trim()) return lbl.textContent.trim();
  }
  const parentLabel = el.closest("label");
  if (parentLabel?.textContent?.trim()) return parentLabel.textContent.trim();
  const placeholder = el.getAttribute("placeholder")?.trim();
  if (placeholder) return placeholder;
  const title = el.getAttribute("title")?.trim();
  if (title) return title;
  return (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80);
}

/** Briefly highlights the element Maya interacts with so the user sees her operating the UI. */
function highlightElement(el: Element) {
  const html = el as HTMLElement;
  try {
    html.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
  } catch {
    // Ignore scroll errors
  }
  const prevOutline = html.style.outline;
  const prevOffset = html.style.outlineOffset;
  const prevTransition = html.style.transition;
  html.style.transition = "outline 180ms ease";
  html.style.outline = "2.5px solid #8B5CF6";
  html.style.outlineOffset = "3px";
  setTimeout(() => {
    html.style.outline = prevOutline;
    html.style.outlineOffset = prevOffset;
    html.style.transition = prevTransition;
  }, 1400);
}

/** React 19-safe native value setter so controlled inputs/selects update React state reliably. */
function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
      ? window.HTMLSelectElement.prototype
      : window.HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
  if (descriptor?.set) {
    descriptor.set.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

export function isSensitiveAction(label: string): boolean {
  return /\b(delete|remove|save|submit|confirm|publish|archive|cancel order|complete sale|place order|reset|clear all)\b/i.test(
    label
  );
}

/** Inspects the currently visible page DOM (excluding Maya's own overlay) like Playwright snapshots. */
export function inspectCurrentPage() {
  const path = window.location.pathname;
  const heading =
    Array.from(document.querySelectorAll("h1, h2"))
      .find((el) => isVisible(el))
      ?.textContent?.trim() || "";
  const modal = Array.from(document.querySelectorAll('[role="dialog"]')).find((el) => isVisible(el));
  const buttons = Array.from(document.querySelectorAll("button, [role='button'], [role='tab']"))
    .filter((el) => isVisible(el))
    .map((el) => getElementLabel(el))
    .filter(Boolean)
    .slice(0, 28);
  const links = Array.from(document.querySelectorAll("a[href]"))
    .filter((el) => isVisible(el))
    .map((el) => getElementLabel(el))
    .filter(Boolean)
    .slice(0, 20);
  const inputs = Array.from(document.querySelectorAll("input, textarea"))
    .filter((el) => isVisible(el) && (el as HTMLInputElement).type !== "hidden")
    .map((el) => {
      const inp = el as HTMLInputElement;
      return {
        label: getElementLabel(inp),
        placeholder: inp.placeholder || "",
        type: inp.type || "text",
        value: inp.type === "password" ? "***" : inp.value,
      };
    })
    .slice(0, 16);
  const selects = Array.from(document.querySelectorAll("select"))
    .filter((el) => isVisible(el))
    .map((el) => {
      const sel = el as HTMLSelectElement;
      return {
        label: getElementLabel(sel),
        value: sel.value,
        options: Array.from(sel.options).map((o) => o.text.trim()).slice(0, 16),
      };
    })
    .slice(0, 12);

  return {
    path,
    heading,
    openModal: modal ? modal.querySelector("h2, h3")?.textContent?.trim() || "Dialog open" : null,
    buttons: [...new Set(buttons)],
    links: [...new Set(links)],
    inputs,
    selects,
  };
}

function findCardOrRow(productName: string): HTMLElement | null {
  const q = normalize(productName);
  if (!q) return null;
  const containers = Array.from(
    document.querySelectorAll("tbody tr, main .retail-card, [class*='rounded-xl'][class*='border']")
  ).filter((el) => isVisible(el)) as HTMLElement[];

  // Prefer the smallest matching container (the specific product card/row, not a wrapper grid).
  const matches = containers.filter((el) => normalize(el.textContent || "").includes(q));
  if (matches.length === 0) {
    const tokens = q.split(" ").filter((t) => t.length > 1);
    const tokenMatches = containers
      .map((el) => {
        const text = normalize(el.textContent || "");
        const score = tokens.filter((t) => text.includes(t)).length;
        return { el, score, len: text.length };
      })
      .filter((m) => m.score >= Math.max(1, tokens.length - 1))
      .sort((a, b) => b.score - a.score || a.len - b.len);
    return tokenMatches[0]?.el || null;
  }
  return matches.sort((a, b) => (a.textContent?.length || 0) - (b.textContent?.length || 0))[0];
}

function findClickable(target: string): HTMLElement | null {
  const q = normalize(target);
  if (!q) return null;

  // Handle ordinal references like "first product" / "first item" / "first row"
  if (/\b(first|1st)\b/.test(q)) {
    const firstRow = Array.from(document.querySelectorAll("tbody tr, main .retail-card")).find((el) =>
      isVisible(el)
    );
    if (firstRow) {
      const btn = firstRow.querySelector("button, a") as HTMLElement | null;
      return btn || (firstRow as HTMLElement);
    }
  }

  const candidates = Array.from(
    document.querySelectorAll("button, a[href], [role='button'], [role='tab']")
  ).filter((el) => isVisible(el)) as HTMLElement[];

  // Exact match first, then substring match
  const exact = candidates.find((el) => normalize(getElementLabel(el)) === q);
  if (exact) return exact;

  const partial = candidates.find((el) => normalize(getElementLabel(el)).includes(q));
  if (partial) return partial;

  // Card/row-scoped fallback: e.g. "add parle g" -> finds "Add" inside the Parle-G card
  const actionMatch = q.match(/^(add|edit|delete|remove|open|view|qr|actions?)\s+(.+)$/);
  if (actionMatch) {
    const [, act, namePart] = actionMatch;
    const card = findCardOrRow(namePart);
    if (card) {
      const cardButtons = Array.from(
        card.querySelectorAll("button, a[href], [role='button']")
      ).filter((el) => isVisible(el)) as HTMLElement[];
      const matchBtn =
        cardButtons.find((b) => normalize(getElementLabel(b)).includes(act)) ||
        cardButtons[0];
      if (matchBtn) return matchBtn;
    }
  }

  // Token overlap fallback
  const tokens = q.split(" ").filter((t) => t.length > 1);
  let best: { el: HTMLElement; score: number } | null = null;
  for (const el of candidates) {
    const label = normalize(getElementLabel(el));
    const score = tokens.filter((t) => label.includes(t)).length;
    if (score > 0 && (!best || score > best.score)) {
      best = { el, score };
    }
  }
  return best?.el || null;
}

function findInput(fieldHint?: string): HTMLInputElement | HTMLTextAreaElement | null {
  const inputs = Array.from(document.querySelectorAll("input, textarea")).filter(
    (el) =>
      isVisible(el) &&
      !["hidden", "checkbox", "radio", "file", "submit", "button"].includes(
        (el as HTMLInputElement).type
      )
  ) as Array<HTMLInputElement | HTMLTextAreaElement>;

  if (!fieldHint) {
    return (
      inputs.find(
        (i) =>
          /search/i.test(i.placeholder || "") ||
          /search/i.test(i.getAttribute("aria-label") || "") ||
          i.type === "search"
      ) ||
      inputs[0] ||
      null
    );
  }

  const q = normalize(fieldHint);
  return (
    inputs.find((i) => normalize(getElementLabel(i)) === q) ||
    inputs.find((i) => normalize(getElementLabel(i)).includes(q)) ||
    inputs.find((i) => normalize(i.placeholder || "").includes(q)) ||
    inputs.find((i) => q.includes("search") && /search/i.test(i.placeholder || "")) ||
    null
  );
}

function findSelect(fieldHint: string): HTMLSelectElement | null {
  const selects = Array.from(document.querySelectorAll("select")).filter((el) =>
    isVisible(el)
  ) as HTMLSelectElement[];
  if (!selects.length) return null;
  if (!fieldHint) return selects[0];
  const q = normalize(fieldHint);
  return (
    selects.find((s) => normalize(getElementLabel(s)).includes(q)) ||
    selects.find((s) =>
      Array.from(s.options).some((o) => normalize(o.text).includes(q) || normalize(o.value).includes(q))
    ) ||
    selects[0]
  );
}

async function waitForPageReady(ms = 90) {
  await new Promise((r) => setTimeout(r, ms));
}

async function waitForCondition(fn: () => boolean, maxWaitMs = 2200, intervalMs = 40): Promise<boolean> {
  const start = performance.now();
  while (performance.now() - start < maxWaitMs) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return fn();
}

async function waitForRoute(targetPath: string, maxWaitMs = 2600) {
  const cleanTarget = targetPath.split("?")[0];
  await waitForCondition(() => window.location.pathname === cleanTarget, maxWaitMs, 40);
  // Let the new page render its first interactive control/heading.
  await waitForCondition(
    () => Boolean(document.querySelector("main h1, main button, main input, main table")),
    1200,
    40
  );
  await waitForPageReady(60);
}

export interface BrowserActionResult {
  ok: boolean;
  message: string;
  needsApproval?: boolean;
  approvalSummary?: string;
  data?: Record<string, unknown>;
}

/**
 * Executes a verified, accessible, Playwright-semantics action directly in the
 * user's live authenticated Retail IQ browser tab.
 */
export async function executeBrowserAction(
  name: string,
  args: Record<string, unknown>,
  router: PageRouterAdapter,
  options: { confirmed?: boolean } = {}
): Promise<BrowserActionResult> {
  try {
    switch (name) {
      case "navigateToPage": {
        const destination = String(args.destination || "").trim();
        const match = resolveRoute(destination);
        if (!match) {
          logMayaAudit({
            tool: name,
            target: destination,
            status: "error",
            detail: "Unknown destination route",
          });
          return {
            ok: false,
            message: `I couldn't find a page matching "${destination}". Try Dashboard, Inventory, Bills & Sales, Expiry Alerts, Smart Suggestions, Promotions, Reports, Settings, QR Scanner, or Voice Entry.`,
          };
        }
        if (window.location.pathname !== match.route) {
          router.push(match.route);
          await waitForRoute(match.route);
        }
        logMayaAudit({
          tool: name,
          target: match.route,
          status: "ok",
          detail: `Navigated to ${match.label}`,
        });
        return {
          ok: true,
          message: `Opened ${match.label} (${match.route}).`,
          data: inspectCurrentPage(),
        };
      }

      case "goBack": {
        const prevPath = window.location.pathname;
        router.back();
        await waitForCondition(() => window.location.pathname !== prevPath, 1500, 40);
        await waitForPageReady(60);
        logMayaAudit({ tool: name, status: "ok", detail: "Went back to previous page" });
        return { ok: true, message: "Went back to the previous page.", data: inspectCurrentPage() };
      }

      case "goForward": {
        const prevPath = window.location.pathname;
        router.forward();
        await waitForCondition(() => window.location.pathname !== prevPath, 1500, 40);
        await waitForPageReady(60);
        logMayaAudit({ tool: name, status: "ok", detail: "Went forward" });
        return { ok: true, message: "Moved forward.", data: inspectCurrentPage() };
      }

      case "scrollPage": {
        const direction = String(args.direction || "down").toLowerCase();
        const amount = Number(args.amount) || 520;
        if (direction === "top") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        } else if (direction === "bottom") {
          window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
        } else if (direction === "up") {
          window.scrollBy({ top: -Math.abs(amount), behavior: "smooth" });
        } else {
          window.scrollBy({ top: Math.abs(amount), behavior: "smooth" });
        }
        await waitForPageReady(60);
        logMayaAudit({ tool: name, target: direction, status: "ok", detail: `Scrolled ${direction}` });
        return { ok: true, message: `Scrolled ${direction}.` };
      }

      case "addProductToBill": {
        const productName = String(args.productName || "").trim();
        const qty = Math.max(1, Math.min(50, Math.floor(Number(args.quantity) || 1)));
        if (!productName) {
          return { ok: false, message: "Please specify which product to add to the bill." };
        }
        if (window.location.pathname !== "/bills-sales") {
          router.push("/bills-sales");
          await waitForRoute("/bills-sales");
        }
        // Wait for product cards or search bar on /bills-sales
        await waitForCondition(
          () => Boolean(findCardOrRow(productName) || findInput("search")),
          2400,
          40
        );
        let card = findCardOrRow(productName);
        if (!card) {
          const searchInp = findInput("search");
          if (searchInp) {
            setNativeValue(searchInp, productName);
            await waitForCondition(() => Boolean(findCardOrRow(productName)), 1200, 40);
            card = findCardOrRow(productName);
          }
        }
        if (!card) {
          return { ok: false, message: `I couldn't find "${productName}" in available counter stock.` };
        }
        const addBtn = Array.from(card.querySelectorAll("button")).find(
          (b) => isVisible(b) && /\badd\b|\+/i.test(getElementLabel(b) || b.textContent || "")
        ) as HTMLButtonElement | undefined;
        if (!addBtn || addBtn.disabled) {
          return { ok: false, message: `"${productName}" is currently out of stock or cannot be added.` };
        }
        highlightElement(addBtn);
        for (let i = 0; i < qty; i++) {
          if (addBtn.disabled) break;
          addBtn.click();
          await waitForPageReady(45);
        }
        logMayaAudit({
          tool: name,
          target: productName,
          status: "ok",
          detail: `Added ${qty} × ${productName} to bill`,
        });
        return {
          ok: true,
          message: `Added ${qty} × ${productName} to the bill.`,
        };
      }

      case "clickProductAction": {
        const productName = String(args.productName || "").trim();
        const action = String(args.action || "").trim();
        const card = findCardOrRow(productName);
        if (!card) {
          return { ok: false, message: `I couldn't find "${productName}" on the current page.` };
        }
        const btns = Array.from(card.querySelectorAll("button, a[href], [role='button']")).filter((el) =>
          isVisible(el)
        ) as HTMLElement[];
        const targetBtn =
          btns.find((b) => normalize(getElementLabel(b)).includes(normalize(action))) ||
          (action ? null : btns[0]);
        if (!targetBtn) {
          return {
            ok: false,
            message: `I found "${productName}", but couldn't find a "${action}" button inside it.`,
          };
        }
        const label = getElementLabel(targetBtn) || action;
        if (isSensitiveAction(label) && !options.confirmed) {
          logMayaAudit({
            tool: name,
            target: `${productName}: ${label}`,
            status: "blocked",
            detail: "Awaiting explicit user approval",
          });
          return {
            ok: false,
            needsApproval: true,
            approvalSummary: `${label} on "${productName}"`,
            message: `This action ("${label}" on "${productName}") modifies or deletes data. Please confirm before I proceed.`,
          };
        }
        highlightElement(targetBtn);
        targetBtn.click();
        await waitForPageReady(90);
        logMayaAudit({
          tool: name,
          target: `${productName}: ${label}`,
          status: "ok",
          detail: `Clicked "${label}" on "${productName}"`,
        });
        return { ok: true, message: `Clicked "${label}" on "${productName}".` };
      }

      case "searchWebsite": {
        const query = String(args.query || "").trim();
        let searchInput = findInput("search");
        if (!searchInput) {
          await waitForCondition(() => Boolean(findInput("search")), 1600, 40);
          searchInput = findInput("search");
        }
        if (!searchInput) {
          return {
            ok: false,
            message: "I couldn't find a search box on this page.",
          };
        }
        highlightElement(searchInput);
        setNativeValue(searchInput, query);
        logMayaAudit({ tool: name, target: query, status: "ok", detail: `Searched for "${query}"` });
        return { ok: true, message: `Searched for "${query}".` };
      }

      case "typeIntoField": {
        const field = String(args.field || "").trim();
        const value = String(args.value ?? "");
        const input = findInput(field);
        if (!input) {
          return { ok: false, message: `I couldn't find an input field matching "${field}".` };
        }
        highlightElement(input);
        setNativeValue(input, value);
        logMayaAudit({ tool: name, target: field, status: "ok", detail: `Typed "${value}" into ${field}` });
        return { ok: true, message: `Entered "${value}" into ${getElementLabel(input) || field}.` };
      }

      case "selectOption": {
        const field = String(args.field || "").trim();
        const optionText = String(args.option || "").trim();
        const select = findSelect(field || optionText);
        if (!select) {
          return { ok: false, message: `I couldn't find a dropdown matching "${field}".` };
        }
        const optQ = normalize(optionText);
        const match =
          Array.from(select.options).find((o) => normalize(o.text) === optQ || normalize(o.value) === optQ) ||
          Array.from(select.options).find(
            (o) => normalize(o.text).includes(optQ) || normalize(o.value).includes(optQ)
          );
        if (!match) {
          return {
            ok: false,
            message: `Option "${optionText}" not found. Available: ${Array.from(select.options)
              .map((o) => o.text.trim())
              .join(", ")}`,
          };
        }
        highlightElement(select);
        setNativeValue(select, match.value);
        logMayaAudit({
          tool: name,
          target: field,
          status: "ok",
          detail: `Selected "${match.text.trim()}"`,
        });
        return { ok: true, message: `Selected "${match.text.trim()}".` };
      }

      case "clickElement": {
        const target = String(args.target || "").trim();
        const el = findClickable(target);
        if (!el) {
          return {
            ok: false,
            message: `I couldn't find a clickable element matching "${target}" on this page.`,
          };
        }
        const label = getElementLabel(el) || target;
        if (isSensitiveAction(label) && !options.confirmed) {
          logMayaAudit({
            tool: name,
            target: label,
            status: "blocked",
            detail: "Awaiting explicit user approval",
          });
          return {
            ok: false,
            needsApproval: true,
            approvalSummary: `Click "${label}"`,
            message: `This action ("${label}") modifies or deletes data. Please confirm before I proceed.`,
          };
        }
        highlightElement(el);
        el.click();
        await waitForPageReady(280);
        logMayaAudit({ tool: name, target: label, status: "ok", detail: `Clicked "${label}"` });
        return { ok: true, message: `Clicked "${label}".`, data: inspectCurrentPage() };
      }

      case "closeModal": {
        const closeBtn = Array.from(
          document.querySelectorAll('button[aria-label*="close" i], [role="dialog"] button')
        ).find((el) => isVisible(el) && /close|cancel|×|x/i.test(getElementLabel(el))) as
          | HTMLElement
          | undefined;
        if (closeBtn) {
          closeBtn.click();
          logMayaAudit({ tool: name, status: "ok", detail: "Closed modal" });
          return { ok: true, message: "Closed the open dialog." };
        }
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return { ok: true, message: "Sent close command." };
      }

      case "inspectCurrentPage":
      case "getCurrentPageState": {
        const snapshot = inspectCurrentPage();
        return {
          ok: true,
          message: `Currently on ${snapshot.path}${snapshot.heading ? ` (${snapshot.heading})` : ""}.`,
          data: snapshot,
        };
      }

      default:
        return { ok: false, message: `Unknown browser action: ${name}` };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Browser action failed.";
    logMayaAudit({ tool: name, status: "error", detail: msg });
    return { ok: false, message: msg };
  }
}
