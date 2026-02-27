import type { ReactNode } from "react";


export default function Layout({ children }: { children: ReactNode }) {
 

  return (
    <div className="flex h-screen w-screen">
      {/* Sidebar */}
      <aside className="w-64 bg-[#357482] text-white flex flex-col">
        <div className="text-2xl font-bold p-4 border-b border-[#285a63]">AMCO ERP</div>
        {/* nav buttons */}
      </aside>

      {/* Content */}
      <main className="flex-1 bg-gray-100 overflow-y-auto">{children}</main>
    </div>
  );
}
