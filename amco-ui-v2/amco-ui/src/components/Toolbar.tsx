export default function Toolbar({ title, children }:{ title:string; children?:React.ReactNode }) {
    return (
      <div className="sticky top-0 z-10 bg-white/80 backdrop-blur border-b">
        <div className="mx-auto max-w-7xl px-4 py-3 flex items-center gap-3">
          <div className="text-xl font-semibold">{title}</div>
          <div className="ml-auto flex items-center gap-2">{children}</div>
        </div>
      </div>
    );
  }
  