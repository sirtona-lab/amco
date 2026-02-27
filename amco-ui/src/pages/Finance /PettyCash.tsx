import Layout from "../../components/Layout";

export default function PettyCash() {
  const transactions = Array.from({ length: 150 }).map((_, i) => ({
    id: i,
    purpose: `Expense ${i}`,
    amount: (Math.random() * 500).toFixed(0),
    date: "2025-09-18",
  }));

  return (
    <Layout>
      <h2 className="text-2xl font-bold mb-4">Petty Cash</h2>

      <form className="bg-white shadow rounded p-6 mb-6">
        <div className="grid grid-cols-2 gap-4">
          <input placeholder="Purpose" className="border p-2 rounded" />
          <input placeholder="Amount (ETB)" className="border p-2 rounded" />
        </div>
        <button className="mt-4 bg-amco-blue text-cyan-800 px-4 py-2 rounded hover:bg-amco-blue/90">
          Add Transaction
        </button>
      </form>

      <div className="bg-white rounded shadow overflow-y-auto h-[400px]">
        <table className="w-full">
          <thead className="bg-gray-200 sticky top-0">
            <tr>
              <th className="p-2 text-left">Purpose</th>
              <th className="p-2">Amount</th>
              <th className="p-2">Date</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map(t => (
              <tr key={t.id} className="border-t hover:bg-gray-50">
                <td className="p-2">{t.purpose}</td>
                <td className="p-2 text-center">{t.amount}</td>
                <td className="p-2 text-center">{t.date}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Layout>
  );
}
