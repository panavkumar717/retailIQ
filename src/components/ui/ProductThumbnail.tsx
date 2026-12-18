"use client";

import React, { useState } from "react";

function detectKind(name: string, category?: string): string {
  const text = `${name} ${category || ""}`.toLowerCase();
  if (/(butter)/.test(text) && !/(biscuit|cookie)/.test(text)) return "butter";
  if (/(milk|dairy|curd|paneer|cheese)/.test(text)) return "dairy";
  if (/(bread|bakery|bun|cake)/.test(text)) return "bakery";
  if (/(biscuit|cookie|snack|chips|namkeen)/.test(text)) return "biscuit";
  if (/(atta|wheat|rice|flour|dal|sugar|salt|oil|staple)/.test(text)) return "staples";
  if (/(tea|coffee|drink|juice|soda|beverage|water)/.test(text)) return "beverage";
  if (/(soap|dove|shampoo|cream|paste|personal)/.test(text)) return "care";
  if (/(medicine|tablet|syrup|pill|pharma)/.test(text)) return "medicine";
  return "box";
}

const ONLINE_DEFAULT_IMAGES: Record<string, string> = {
  biscuit: "https://commons.wikimedia.org/wiki/Special:FilePath/Butter_cookies.jpg?width=300",
  dairy: "https://commons.wikimedia.org/wiki/Special:FilePath/Milk_carton.jpg?width=300",
  butter: "https://commons.wikimedia.org/wiki/Special:FilePath/Hand-made_butter.jpg?width=300",
  bakery: "https://commons.wikimedia.org/wiki/Special:FilePath/Whole_wheat_bread.jpg?width=300",
  staples: "https://commons.wikimedia.org/wiki/Special:FilePath/Atta_flour.jpg?width=300",
  beverage: "https://commons.wikimedia.org/wiki/Special:FilePath/Black_tea.jpg?width=300",
  care: "https://commons.wikimedia.org/wiki/Special:FilePath/Dove_IIII.jpg?width=300",
};

function AutoProductSvg({ kind }: { kind: string }) {
  switch (kind) {
    case "dairy":
      return (
        <svg viewBox="0 0 40 40" className="w-full h-full" fill="none">
          <rect width="40" height="40" rx="8" fill="#F4F2EC" />
          <path d="M14 14L20 9L26 14V30C26 30.6 25.6 31 25 31H15C14.4 31 14 30.6 14 30V14Z" fill="#FFFFFF" stroke="#68765B" strokeWidth="1.6" />
          <path d="M14 15H26" stroke="#A5AF94" strokeWidth="1.5" />
          <circle cx="20" cy="22" r="3" fill="#EDF0E8" stroke="#68765B" strokeWidth="1.4" />
        </svg>
      );
    case "bakery":
      return (
        <svg viewBox="0 0 40 40" className="w-full h-full" fill="none">
          <rect width="40" height="40" rx="8" fill="#F8F2E7" />
          <path d="M10 19C10 14.5 14.5 12 20 12C25.5 12 30 14.5 30 19V27C30 28.1 29.1 29 28 29H12C10.9 29 10 28.1 10 27V19Z" fill="#FFFFFF" stroke="#B58B4C" strokeWidth="1.6" />
          <path d="M15 17V25M20 16V25M25 17V25" stroke="#D9BE94" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case "biscuit":
      return (
        <svg viewBox="0 0 40 40" className="w-full h-full" fill="none">
          <rect width="40" height="40" rx="8" fill="#F8F2E7" />
          <circle cx="20" cy="20" r="9.5" fill="#FFFFFF" stroke="#B58B4C" strokeWidth="1.6" />
          <circle cx="17" cy="17" r="1.2" fill="#B58B4C" />
          <circle cx="23" cy="18" r="1.2" fill="#B58B4C" />
          <circle cx="19" cy="23" r="1.2" fill="#B58B4C" />
          <circle cx="23.5" cy="22.5" r="1" fill="#B58B4C" />
        </svg>
      );
    case "staples":
      return (
        <svg viewBox="0 0 40 40" className="w-full h-full" fill="none">
          <rect width="40" height="40" rx="8" fill="#F4F2EC" />
          <path d="M13 13H27L29 29C29 30.1 28.1 31 27 31H13C11.9 31 11 30.1 11 29L13 13Z" fill="#FFFFFF" stroke="#68765B" strokeWidth="1.6" />
          <path d="M15 13L17 9H23L25 13" stroke="#68765B" strokeWidth="1.5" strokeLinejoin="round" />
          <rect x="15" y="18" width="10" height="6" rx="1.5" fill="#EDF0E8" stroke="#A5AF94" strokeWidth="1.2" />
        </svg>
      );
    case "beverage":
      return (
        <svg viewBox="0 0 40 40" className="w-full h-full" fill="none">
          <rect width="40" height="40" rx="8" fill="#EEF3EE" />
          <rect x="13" y="11" width="14" height="19" rx="2.5" fill="#FFFFFF" stroke="#648365" strokeWidth="1.6" />
          <path d="M13 17H27" stroke="#A5AF94" strokeWidth="1.5" />
          <circle cx="20" cy="23" r="2.5" fill="#EDF0E8" stroke="#648365" strokeWidth="1.3" />
        </svg>
      );
    case "care":
      return (
        <svg viewBox="0 0 40 40" className="w-full h-full" fill="none">
          <rect width="40" height="40" rx="8" fill="#F4F2EC" />
          <rect x="10" y="15" width="20" height="11" rx="5.5" fill="#FFFFFF" stroke="#68765B" strokeWidth="1.6" />
          <path d="M15 20.5H25" stroke="#A5AF94" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "medicine":
      return (
        <svg viewBox="0 0 40 40" className="w-full h-full" fill="none">
          <rect width="40" height="40" rx="8" fill="#F9EDEA" />
          <rect x="11" y="13" width="18" height="14" rx="3" fill="#FFFFFF" stroke="#B96C5C" strokeWidth="1.6" />
          <path d="M20 16.5V23.5M16.5 20H23.5" stroke="#B96C5C" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 40 40" className="w-full h-full" fill="none">
          <rect width="40" height="40" rx="8" fill="#EDF0E8" />
          <rect x="11" y="12" width="18" height="17" rx="2.5" fill="#FFFFFF" stroke="#68765B" strokeWidth="1.6" />
          <path d="M11 17H29M17 12V17" stroke="#A5AF94" strokeWidth="1.5" />
        </svg>
      );
  }
}

export function ProductThumbnail({
  name,
  category,
  imageUrl,
  size = "md",
}: {
  name: string;
  category?: string;
  imageUrl?: string;
  size?: "sm" | "md" | "lg";
}) {
  const [imgError, setImgError] = useState(false);

  const dims =
    size === "sm"
      ? "w-9 h-9"
      : size === "lg"
        ? "w-14 h-14"
        : "w-11 h-11";

  const kind = detectKind(name, category);
  const resolvedUrl =
    imageUrl && imageUrl.trim() ? imageUrl.trim() : ONLINE_DEFAULT_IMAGES[kind];

  if (resolvedUrl && !imgError) {
    return (
      <img
        src={resolvedUrl}
        alt={name}
        onError={() => setImgError(true)}
        className={`${dims} rounded-lg object-cover border border-border-warm bg-white shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${dims} rounded-lg border border-border-warm overflow-hidden shrink-0`}
      title={name}
    >
      <AutoProductSvg kind={kind} />
    </div>
  );
}
