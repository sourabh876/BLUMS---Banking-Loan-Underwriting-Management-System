import { Link } from "react-router-dom";

export const Footer = () => (
  <footer className="border-t border-slate-800 bg-slate-900 text-slate-300">
    <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
      <div>
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-sm font-bold text-white">
            B
          </span>
          <span className="text-lg font-bold text-white">BLUMS</span>
        </div>
        <p className="mt-3 text-sm text-slate-400">
          Banking Loan Underwriting &amp; Management System. Transparent credit
          assessment, fast approvals, and enterprise-grade security.
        </p>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-white">Loan Solutions</h3>
        <ul className="mt-3 space-y-2 text-sm text-slate-400">
          <li><Link to="/products" className="hover:text-white">Home Loans</Link></li>
          <li><Link to="/products" className="hover:text-white">Personal Loans</Link></li>
          <li><Link to="/products" className="hover:text-white">Business Capital</Link></li>
          <li><Link to="/products" className="hover:text-white">Vehicle Finance</Link></li>
        </ul>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-white">Portals</h3>
        <ul className="mt-3 space-y-2 text-sm text-slate-400">
          <li><Link to="/login" className="hover:text-white">Customer Login</Link></li>
          <li><Link to="/login?mode=staff" className="hover:text-white">Staff &amp; Underwriter Login</Link></li>
          <li><Link to="/register" className="hover:text-white">Open Customer Account</Link></li>
          <li><Link to="/about" className="hover:text-white">About BLUMS</Link></li>
        </ul>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-white">Compliance &amp; Support</h3>
        <p className="mt-3 text-sm text-slate-400">
          256-bit encrypted sessions, two-person underwriting approval controls,
          and full immutable audit trails.
        </p>
        <p className="mt-2 text-xs text-emerald-400">support@blums-bank.example</p>
      </div>
    </div>
    <div className="border-t border-slate-800 py-4 text-center text-xs text-slate-500">
      © {new Date().getFullYear()} BLUMS Financial Services. All rights reserved.
    </div>
  </footer>
);
