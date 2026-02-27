import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { ROLE_HOME } from "../nav/roleHome";

export default function Login() {
  const { login, user, role } = useAuth();          // <-- role + user come from your context
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // 👇 redirect AFTER context updates (user becomes non-null)
  useEffect(() => {
    if (!user || !role) return;
    const home = ROLE_HOME[role] ?? "/finance";
    navigate(home, { replace: true });
  }, [user, role, navigate]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const ok = login(email.trim(), password);      // <-- boolean per your AuthContext
      if (!ok) {
        setError("Invalid credentials. Please try again.");
        return;
      }
      // do nothing here — the useEffect above will fire when user is set
    } catch (err) {
      console.error(err);
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full h-screen bg-cyan-700 flex items-center justify-center">
      <div className="bg-white shadow-xl rounded-lg w-full max-w-md p-8">
        <h1 className="text-3xl font-bold text-center mb-6 text-[#357482]">AMCO</h1>

        {error && <p className="text-red-600 text-center mb-4 text-sm">{error}</p>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="name@amco.com"
              className="w-full border border-gray-300 p-3 rounded focus:outline-none focus:ring-2 focus:ring-[#357482]"
              autoComplete="username"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full border border-gray-300 p-3 rounded focus:outline-none focus:ring-2 focus:ring-[#357482]"
              autoComplete="current-password"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#357482] text-white py-3 rounded-lg font-semibold hover:bg-[#2d5f6b] transition disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <p className="text-xs text-gray-500 text-center mt-6">
          © {new Date().getFullYear()} AMCO Interior Design & Furniture
        </p>
      </div>
    </div>
  );
}
