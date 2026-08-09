import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { PRIMARY_NAV, SECONDARY_NAV } from "@/components/shell/nav";
import { marketData, aiProvider } from "@/lib/providers";
import { useI18n } from "@/lib/i18n";

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const navigate = useNavigate();
  const { t, locale } = useI18n();
  useEffect(() => { const onKey=(e:KeyboardEvent)=>{if(e.key.toLowerCase()==="k"&&(e.metaKey||e.ctrlKey)){e.preventDefault();onOpenChange(!open)}};window.addEventListener("keydown",onKey);return()=>window.removeEventListener("keydown",onKey);},[open,onOpenChange]);
  const go=(to:string)=>{onOpenChange(false);void navigate({to});};
  return <CommandDialog open={open} onOpenChange={onOpenChange}>
    <CommandInput placeholder={t("search")}/>
    <CommandList><CommandEmpty>{locale==="ru"?"Команда VETO не найдена.":"No matching VETO command."}</CommandEmpty>
      <CommandGroup heading={locale==="ru"?"Рынки":"Markets"}>{marketData.listMarkets().map(m=><CommandItem key={m.symbol} value={`${m.symbol} ${m.name}`} onSelect={()=>go(`/terminal/${m.symbol}`)}><span className="num w-14 font-medium">{m.symbol}</span><span className="text-muted-foreground">{locale==="ru"?"Открыть":"Open"} {m.name}</span></CommandItem>)}</CommandGroup>
      <CommandSeparator/><CommandGroup heading={locale==="ru"?"Навигация":"Navigate"}>{[...PRIMARY_NAV,...SECONDARY_NAV].map(n=>{const label=t(n.labelKey)||n.fallback;return <CommandItem key={n.to} value={label} onSelect={()=>go(n.to)}><n.icon className="size-4"/>{label}</CommandItem>})}</CommandGroup>
      <CommandSeparator/><CommandGroup heading={locale==="ru"?"Спросить VETO AI":"Ask VETO AI"}>{aiProvider.suggestions().slice(0,5).map(q=><CommandItem key={q} value={q} onSelect={()=>go("/ai")}>{q}</CommandItem>)}</CommandGroup>
    </CommandList>
  </CommandDialog>;
}
