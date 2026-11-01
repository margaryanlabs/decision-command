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
import { ADVANCED_NAV, FOOTER_NAV, PRIMARY_NAV, PUBLIC_NAV, SECONDARY_NAV } from "@/components/shell/nav";
import { TOOL_GROUPS } from "@/domain/veto-workspace-taxonomy";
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
  const toolNav = [...SECONDARY_NAV, ...ADVANCED_NAV];
  const groupedTools = TOOL_GROUPS.map((group) => ({
    ...group,
    items: group.paths
      .map((path) => toolNav.find((item) => item.to === path))
      .filter((item): item is (typeof toolNav)[number] => Boolean(item)),
  }));
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder={t("search")} />
      <CommandList>
        <CommandEmpty>
          {locale === "ru" ? "Команда VETO не найдена." : "No matching VETO command."}
        </CommandEmpty>
        {authenticated ? (
          <>
            <CommandGroup heading={locale === "ru" ? "Главные пространства" : "Core workspaces"}>
              {PRIMARY_NAV.map((n) => {
                const label = t(n.labelKey) || n.fallback;
                return (
                  <CommandItem key={n.to} value={label} onSelect={() => go(n.to)}>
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
            {groupedTools.map((group) => (
              <CommandGroup key={group.id} heading={locale === "ru" ? group.ru : group.en}>
                {group.items.map((n) => {
                  const label = t(n.labelKey) || n.fallback;
                  return (
                    <CommandItem key={n.to} value={label} onSelect={() => go(n.to)}>
                      <n.icon className="size-4" />
                      {label}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ))}
            <CommandGroup heading={locale === "ru" ? "Настройки" : "Settings"}>
              {FOOTER_NAV.map((n) => {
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
