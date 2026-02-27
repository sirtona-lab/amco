export default function Procurement() {
    const requests = [
      { id: 1, item: "Paint Buckets", qty: 20, status: "Pending" },
      { id: 2, item: "Wood Panels", qty: 50, status: "Approved" },
    ];
    return (
      <div>
        <h2 className="text-2xl font-bold mb-4">Procurement Module</h2>
        <table className="w-full bg-white rounded shadow">
          <thead className="bg-gray-200">
            <tr>
              <th className="p-2">Item</th>
              <th className="p-2">Quantity</th>
              <th className="p-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {requests.map(r => (
              <tr key={r.id} className="border-t">
                <td className="p-2">{r.item}</td>
                <td className="p-2 text-center">{r.qty}</td>
                <td className="p-2 text-center">{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  