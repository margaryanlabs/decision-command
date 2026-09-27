import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { ADVANCED_NAV, PRIMARY_NAV, PUBLIC_NAV, SECONDARY_NAV } from "@/components/shell/nav";
import { aiProvider } from "@/lib/providers";
import { useI18n } from "@/lib/i18n";
import { ASSET_CATALOG } from "@/domain/asset-catalog";
import { AssetIdentity } from "@/components/shared/asset-identity";

export function CommandPalette({
  open,
  onOpenChange,
  authenticated = false,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  authenticated?: boolean;
}) {
  const navigate = useNavigate();
  const { t, locale } = useI18n();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);
  const go = (to: string) => {
    onOpenChange(false);
    void navigate({ to });
  };
  const askAi = (question: string) => {
    onOpenChange(false);
    void navigate({ to: "/ai", search: { q: question } });
  };
  const authenticatedNav = [...PRIMARY_NAV, ...SECONDARY_NAV, ...ADVANCED_NAV];
  const decisionLoopPaths = ["/app", "/gods-eye", "/bots", "/behavior-memory", "/analytics"];
  const decisionLoop = decisionLoopPaths
    .map((path) => authenticatedNav.find((item) => item.to === path))
    .filter((item): item is (typeof authenticatedNav)[number] => Boolean(item));
  const otherAuthenticatedNav = authenticatedNav.filter((item) => !decisionLoopPaths.includes(item.to));
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder={t("search")} />
      <CommandList>
        <CommandEmpty>
          {locale === "ru" ? "Команда VETO не найдена." : "No matching VETO command."}
        </CommandEmpty>
        {authenticated ? (
          <>
            <CommandGroup heading={locale === "ru" ? "Цикл решения VETO" : "VETO Decision Loop"}>
              {decisionLoop.map((n) => {
                const label = t(n.labelKey) || n.fallback;
                return (
                  <CommandItem key={n.to} value={`decision loop ${label}`} onSelect={() => go(n.to)}>
                    <n.icon className="size-4 text-primary" />
                    {label}
                  </CommandItem>
                );
              })}
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading={locale === "ru" ? "Рынки" : "Markets"}>
              {ASSET_CATALOG.map((m) => (
                <CommandItem
                  key={m.symbol}
                  value={`${m.symbol} ${m.name}`}
                  onSelect={() => go(`/asset/${m.symbol}`)}
                >
                  <AssetIdentity symbol={m.symbol} size={30} />
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading={locale === "ru" ? "Остальные разделы" : "More workspaces"}>
              {otherAuthenticatedNav.map((n) => {
                const label = t(n.labelKey) || n.fallback;
                return (
                  <CommandItem key={n.to} value={label} onSelect={() => go(n.to)}>
                    <n.icon className="size-4" />
                    {label}
                  </CommandItem>
                );
              })}
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading={locale === "ru" ? "Спросить VETO AI" : "Ask VETO AI"}>
              {aiProvider
                .suggestions()
                .slice(0, 5)
                .map((q) => (
                  <CommandItem key={q} value={q} onSelect={() => askAi(q)}>
                    {q}
                  </CommandItem>
                ))}
            </CommandGroup>
          </>
        ) : (
          <>
            <CommandGroup heading={locale === "ru" ? "Рынки" : "Markets"}>
              {ASSET_CATALOG.map((m) => (
                <CommandItem
                  key={m.symbol}
                  value={`${m.symbol} ${m.name}`}
                  onSelect={() => go(`/asset/${m.symbol}`)}
                >
                  <AssetIdentity symbol={m.symbol} size={30} />
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading={locale === "ru" ? "Навигация" : "Navigate"}>
            {PUBLIC_NAV.map((n) => {
              const label = t(n.labelKey) || n.fallback;
              return (
                <CommandItem key={n.to} value={label} onSelect={() => go(n.to)}>
                  <n.icon className="size-4" />
                  {label}
                </CommandItem>
              );
            })}
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}
