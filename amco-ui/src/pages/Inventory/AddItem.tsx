import { Link, useLocation, useNavigate } from "react-router-dom";
import InventoryItemForm, { toDto } from "../../components/InventoryItemForm";
import type { InventoryItemFormValues } from "../../components/InventoryItemForm";
import { createInventoryItem, uploadInventoryImage } from "../../lib/inventory";
import * as React from "react";
console.log("APP React:", React.version);


export default function AddInventoryItemPage() {
    const location = useLocation();
    const navigate = useNavigate();
    const inProcurement = location.pathname.startsWith("/procurement");
    const listPath = inProcurement ? "/procurement/items" : "/inventory/items";
    const heading = inProcurement ? "Procurement — Add Item" : "Inventory — Add Item";


    async function handleCreate(values: InventoryItemFormValues) {
        let imageUrl = values.imageUrl ?? null;
        if (values.imageFile) {
          const uploaded = await uploadInventoryImage(values.imageFile);
          imageUrl = uploaded.url;
        }
        const dto = toDto({ ...values, imageUrl });
        await createInventoryItem(dto);
        navigate(listPath);
      }
      

  return (
    <div className="max-w-3xl mx-auto p-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-extrabold">{heading}</h1>
        <div className="flex gap-3">
          <Link to={listPath} className="border rounded-xl px-4 py-2 text-sm hover:bg-gray-50">Back</Link>
        </div>
      </div>

      <section className="bg-white border rounded-2xl p-5">
        <InventoryItemForm submitLabel="Create Item" onSubmit={handleCreate} />
      </section>
    </div>
  );
}
