export default function StatusPill({ text, tone="info" }:{ text:string; tone?: "success"|"danger"|"warn"|"info"}) {
    const colors = {
      success: "bg-emerald-100 text-emerald-700",
      danger: "bg-rose-100 text-rose-700",
      warn: "bg-amber-100 text-amber-700",
      info: "bg-cyan-100 text-cyan-700",
    }[tone];
    return <span className={`inline-block rounded-full px-2 py-0.5 text-xs ${colors}`}>{text}</span>;
  }
  