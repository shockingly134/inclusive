"use client";

import React, { useEffect, useRef } from "react";
import {
  Compass,
  MessageSquareText,
  ShieldCheck,
  UserRound,
  Users,
  VolumeX,
} from "lucide-react";
import { useAccessibility } from "@/components/AccessibilityToolbar";

export type AppTabId = "plans" | "family" | "reviews" | "profile";

export interface AppShellProps {
  activeTab: AppTabId;
  onTabChange: (tab: AppTabId) => void;
  title?: string;
  selectedMemberCount?: number;
  nanoStatus?: "available" | "downloadable" | "unavailable";
  ledgerCount?: number;
  badges?: Partial<Record<AppTabId, number | boolean>>;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

interface TabConfig {
  id: AppTabId;
  label: string;
  headerTitle: string;
  Icon: React.ComponentType<{
    className?: string;
    strokeWidth?: number;
    "aria-hidden"?: boolean;
  }>;
}

const APP_TABS: readonly TabConfig[] = [
  {
    id: "plans",
    label: "Plans",
    headerTitle: "Plans",
    Icon: Compass,
  },
  {
    id: "family",
    label: "Family",
    headerTitle: "Family",
    Icon: Users,
  },
  {
    id: "reviews",
    label: "Reviews",
    headerTitle: "Reviews",
    Icon: MessageSquareText,
  },
  {
    id: "profile",
    label: "Profile",
    headerTitle: "Profile",
    Icon: UserRound,
  },
] as const;

const TAB_ORDER: Record<AppTabId, number> = {
  plans: 0,
  family: 1,
  reviews: 2,
  profile: 3,
};

function getNanoIndicator(
  nanoStatus: NonNullable<AppShellProps["nanoStatus"]>,
): { dotClass: string; shortLabel: string; ariaLabel: string } {
  if (nanoStatus === "available") {
    return {
      dotClass: "bg-[var(--iw-local)]",
      shortLabel: "On-device ready",
      ariaLabel:
        "On-device Gemini Nano ready. Open Profile and privacy controls",
    };
  }
  if (nanoStatus === "downloadable") {
    return {
      dotClass: "bg-[var(--iw-warn)]",
      shortLabel: "Nano available",
      ariaLabel:
        "Gemini Nano can be downloaded. Open Profile and privacy controls",
    };
  }
  return {
    dotClass: "bg-[var(--iw-local)]",
    shortLabel: "Private on device",
    ariaLabel:
      "Your notes stay on this device. Open Profile and privacy controls",
  };
}

function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 40 40"
      width={size}
      height={size}
      role="img"
      aria-label="InclusiWE"
      style={{ width: size, height: size }}
      className="shrink-0"
    >
      <rect x="2" y="2" width="36" height="36" rx="11" fill="#0B5D66" />
      <circle cx="14.5" cy="14" r="3.4" fill="#FFFEFB" />
      <circle cx="24" cy="15.2" r="2.6" fill="#E3F2F3" />
      <path
        d="M8.5 25.5 C12.5 21.5, 17.5 21.5, 20.5 24.5 L24 28 L31.5 19"
        fill="none"
        stroke="#FFFEFB"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AppShell({
  activeTab,
  onTabChange,
  title,
  selectedMemberCount,
  nanoStatus = "unavailable",
  ledgerCount,
  badges,
  headerAction,
  children,
}: AppShellProps) {
  const { isSpeaking, stopSpeaking } = useAccessibility();

  const desktopTabRefs = useRef<Record<AppTabId, HTMLButtonElement | null>>({
    plans: null,
    family: null,
    reviews: null,
    profile: null,
  });

  const mobileTabRefs = useRef<Record<AppTabId, HTMLButtonElement | null>>({
    plans: null,
    family: null,
    reviews: null,
    profile: null,
  });

  // Track directional slide across tabs; skip animation on initial mount
  const previousTabRef = useRef<AppTabId>(activeTab);
  const transitionDirRef = useRef<"none" | "left" | "right">("none");

  if (previousTabRef.current !== activeTab) {
    const prevIdx = TAB_ORDER[previousTabRef.current];
    const nextIdx = TAB_ORDER[activeTab];
    transitionDirRef.current = nextIdx >= prevIdx ? "left" : "right";
    previousTabRef.current = activeTab;
  }

  useEffect(() => {
    if (transitionDirRef.current === "none") return;
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  }, [activeTab]);

  const activeIndex = TAB_ORDER[activeTab];
  const activeConfig = APP_TABS[activeIndex] ?? APP_TABS[0];
  const resolvedTitle = title ?? activeConfig.headerTitle;
  const nanoIndicator = getNanoIndicator(nanoStatus);

  const panelTransitionClass =
    transitionDirRef.current === "left"
      ? "app-tab-slide-left"
      : transitionDirRef.current === "right"
        ? "app-tab-slide-right"
        : "";

  const resolveBadge = (tabId: AppTabId): number | boolean | undefined => {
    if (badges && tabId in badges) {
      return badges[tabId];
    }
    if (tabId === "family" && (selectedMemberCount ?? 0) > 0) {
      return selectedMemberCount;
    }
    if (tabId === "profile" && (ledgerCount ?? 0) > 0) {
      return true;
    }
    return undefined;
  };

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
    orientation: "horizontal" | "vertical",
  ) => {
    const nextKey = orientation === "vertical" ? "ArrowDown" : "ArrowRight";
    const prevKey = orientation === "vertical" ? "ArrowUp" : "ArrowLeft";
    let nextIndex: number | null = null;

    if (event.key === nextKey) {
      nextIndex = (index + 1) % APP_TABS.length;
    } else if (event.key === prevKey) {
      nextIndex = (index - 1 + APP_TABS.length) % APP_TABS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = APP_TABS.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const nextTab = APP_TABS[nextIndex];
      onTabChange(nextTab.id);
      const refMap =
        orientation === "vertical"
          ? desktopTabRefs.current
          : mobileTabRefs.current;
      refMap[nextTab.id]?.focus();
    }
  };

  return (
    <div className="app-shell-frame">
      {/* Desktop Left Navigation Rail (>=768px) */}
      <aside
        aria-label="Primary navigation"
        className="sticky top-0 hidden h-dvh w-[224px] shrink-0 flex-col border-r border-[var(--iw-border-soft)] bg-[var(--iw-rail-bg)] md:flex"
      >
        <div className="flex items-center gap-2.5 px-5 pt-7 pb-7">
          <BrandMark size={30} />
          <span className="font-display text-[22px] font-semibold text-[var(--iw-ink)]">
            Inclusi
            <span className="text-[var(--iw-brand)]">WE</span>
          </span>
        </div>

        <nav
          role="tablist"
          aria-orientation="vertical"
          aria-label="App sections"
          className="relative flex flex-1 flex-col gap-1.5 px-3"
        >
          {/* Fluid gliding active pill behind desktop rail items */}
          <span
            aria-hidden="true"
            style={{
              transform: `translate3d(0, ${activeIndex * 54}px, 0)`,
            }}
            className="app-pill-glide pointer-events-none absolute top-0 right-3 left-3 h-12 rounded-full border border-[var(--iw-brand)]/40 bg-[var(--iw-editorial-frame)] shadow-[0_1px_2px_rgba(26,25,23,0.04)]"
          />

          {APP_TABS.map((tab, index) => {
            const isActive = activeTab === tab.id;
            const badge = resolveBadge(tab.id);
            const Icon = tab.Icon;

            return (
              <button
                key={tab.id}
                ref={(el) => {
                  desktopTabRefs.current[tab.id] = el;
                }}
                id={`desktop-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`app-panel-${tab.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => onTabChange(tab.id)}
                onKeyDown={(event) =>
                  handleTabKeyDown(event, index, "vertical")
                }
                className={`app-press relative z-10 flex h-12 w-full items-center justify-between gap-3 rounded-full py-2.5 pl-3.5 pr-4 text-left text-[15px] font-medium leading-[1.4] ${
                  isActive
                    ? "text-[var(--iw-ink)]"
                    : "text-[var(--iw-ink-secondary)] hover:bg-[var(--iw-editorial-frame)]/55 hover:text-[var(--iw-ink)]"
                }`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 transition-colors duration-150 ${
                      isActive
                        ? "text-[var(--iw-brand)]"
                        : "text-[var(--iw-ink-muted)]"
                    }`}
                    strokeWidth={isActive ? 2 : 1.65}
                    aria-hidden={true}
                  />
                  <span className="truncate">{tab.label}</span>
                </span>

                {typeof badge === "number" && badge > 0 && (
                  <span
                    aria-hidden="true"
                    className={`tabular-nums inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-medium transition-colors duration-150 ${
                      isActive
                        ? "bg-[var(--iw-brand)] text-[var(--iw-brand-ink)]"
                        : "bg-[var(--iw-surface)] text-[var(--iw-ink-secondary)] ring-1 ring-inset ring-[var(--iw-border-soft)]"
                    }`}
                  >
                    {badge > 99 ? "99+" : badge}
                  </span>
                )}

                {badge === true && (
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full bg-[var(--iw-local)]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Quiet rail footer: Read-Aloud stop (when active) + compact privacy status */}
        <div className="mt-auto space-y-2 px-3 pb-5 pt-4">
          {isSpeaking && (
            <button
              type="button"
              onClick={stopSpeaking}
              aria-label="Stop read-aloud"
              className="app-press flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] px-3.5 text-xs font-medium text-[var(--iw-danger-ink)]"
            >
              <VolumeX
                className="h-4 w-4 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Stop read-aloud</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onTabChange("profile")}
            aria-label={nanoIndicator.ariaLabel}
            className="app-press flex min-h-[44px] w-full items-center gap-2.5 rounded-full px-3.5 text-xs font-medium text-[var(--iw-ink-muted)] hover:bg-[var(--iw-editorial-frame)]/65 hover:text-[var(--iw-ink)]"
          >
            <span className="relative inline-flex shrink-0 items-center justify-center">
              <ShieldCheck
                className="h-4 w-4 text-[var(--iw-local)]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span
                aria-hidden="true"
                className={`absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full ${nanoIndicator.dotClass}`}
              />
            </span>
            <span className="truncate">{nanoIndicator.shortLabel}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Slim 56px Sticky Top App Bar (<768px) */}
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--iw-border-soft)] bg-[var(--iw-canvas)]/95 px-4 backdrop-blur-sm md:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandMark size={28} />
          <span className="font-display truncate text-[21px] font-semibold text-[var(--iw-ink)]">
            {resolvedTitle}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isSpeaking && (
            <button
              type="button"
              onClick={stopSpeaking}
              aria-label="Stop read-aloud"
              className="app-hit-target app-press inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] px-3 text-xs font-medium text-[var(--iw-danger-ink)]"
            >
              <VolumeX
                className="h-4 w-4 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Stop</span>
            </button>
          )}

          {headerAction}

          {typeof selectedMemberCount === "number" && (
            <button
              type="button"
              onClick={() => onTabChange("family")}
              aria-label={`${selectedMemberCount} family ${
                selectedMemberCount === 1 ? "member" : "members"
              } active. Open Family`}
              className={`app-hit-target app-press inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium tabular-nums ${
                activeTab === "family"
                  ? "border-[var(--iw-brand-border)] bg-[var(--iw-brand-soft)] text-[var(--iw-brand)]"
                  : "border-[var(--iw-border-soft)] bg-[var(--iw-surface)] text-[var(--iw-ink-secondary)]"
              }`}
            >
              <Users
                className="h-3.5 w-3.5 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{selectedMemberCount}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onTabChange("profile")}
            aria-label={nanoIndicator.ariaLabel}
            className={`app-hit-target app-press relative inline-flex h-9 w-9 items-center justify-center rounded-full border ${
              activeTab === "profile"
                ? "border-[var(--iw-brand-border)] bg-[var(--iw-brand-soft)] text-[var(--iw-brand)]"
                : "border-[var(--iw-border-soft)] bg-[var(--iw-surface)] text-[var(--iw-ink-secondary)]"
            }`}
          >
            <ShieldCheck
              className="h-[18px] w-[18px]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span
              aria-hidden="true"
              className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-[var(--iw-surface)] ${nanoIndicator.dotClass}`}
            />
          </button>
        </div>
      </header>

      {/* Main Content Stage (optimal 840px desktop reading width, crisp directional slide) */}
      <main
        id={`app-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`app-tab-${activeTab}`}
        className="app-nav-clearance min-w-0 flex-1 overflow-x-clip px-4 pt-5 md:px-8 md:py-8 lg:px-10 lg:py-9"
      >
        <div
          key={activeTab}
          className={`mx-auto w-full max-w-[840px] ${panelTransitionClass}`}
        >
          {headerAction && (
            <div className="mb-4 hidden justify-end md:flex">
              {headerAction}
            </div>
          )}
          {children}
        </div>
      </main>

      {/* Mobile Fixed Thumb-Zone 4-Tab Bottom Navigation Bar (<768px) */}
      <nav
        aria-label="Primary sections"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 md:hidden"
      >
        <div className="pointer-events-auto border-t border-[var(--iw-border-soft)] bg-[var(--iw-surface)]/95 backdrop-blur-sm">
          <div
            role="tablist"
            aria-label="App sections"
            style={{
              paddingBottom: "max(0.375rem, env(safe-area-inset-bottom))",
            }}
            className="relative grid grid-cols-4 px-2 pt-1.5"
          >
            {/* Fluid gliding Peranakan Teal pill behind mobile active icon */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 right-2 left-2 h-8"
            >
              <div
                style={{
                  transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
                }}
                className="app-pill-glide flex h-full w-1/4 items-center justify-center"
              >
                <span className="h-8 w-14 rounded-full bg-[var(--iw-brand-soft)] ring-1 ring-inset ring-[var(--iw-brand-border)]/50" />
              </div>
            </div>

            {APP_TABS.map((tab, index) => {
              const isActive = activeTab === tab.id;
              const badge = resolveBadge(tab.id);
              const Icon = tab.Icon;

              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    mobileTabRefs.current[tab.id] = el;
                  }}
                  id={`app-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`app-panel-${tab.id}`}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => onTabChange(tab.id)}
                  onKeyDown={(event) =>
                    handleTabKeyDown(event, index, "horizontal")
                  }
                  className={`app-press relative z-10 flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-[12px] px-1 py-1 text-[12px] font-medium leading-tight ${
                    isActive
                      ? "text-[var(--iw-brand)]"
                      : "text-[var(--iw-ink-muted)]"
                  }`}
                >
                  <span className="relative inline-flex h-8 w-14 items-center justify-center">
                    <Icon
                      className="h-[18px] w-[18px] transition-colors duration-150"
                      strokeWidth={isActive ? 2 : 1.65}
                      aria-hidden={true}
                    />

                    {typeof badge === "number" && badge > 0 && (
                      <span
                        aria-hidden="true"
                        className={`tabular-nums absolute -right-0.5 -top-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none ring-2 ring-[var(--iw-surface)] transition-colors duration-150 ${
                          isActive
                            ? "bg-[var(--iw-brand)] text-[var(--iw-brand-ink)]"
                            : "bg-[var(--iw-ink)] text-[var(--iw-ink-inverse)]"
                        }`}
                      >
                        {badge > 99 ? "99+" : badge}
                      </span>
                    )}

                    {badge === true && (
                      <span
                        aria-hidden="true"
                        className="absolute right-2.5 top-1 h-2 w-2 rounded-full bg-[var(--iw-local)] ring-2 ring-[var(--iw-surface)]"
                      />
                    )}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>
    </div>
  );
}
