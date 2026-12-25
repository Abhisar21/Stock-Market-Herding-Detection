import Link from 'next/link';
import { Radio, LineChart, Lightbulb, History, ShieldCheck, Mail, Lock } from 'lucide-react';

export default function Login() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-hbdDark text-white relative overflow-hidden">
      <div className="w-full max-w-4xl grid md:grid-cols-2 rounded-2xl overflow-hidden border border-hbdBorder shadow-2xl relative z-10">
        {/* Left Panel */}
        <div className="bg-gradient-to-br from-[#111827] to-hbdCard p-10 flex flex-col justify-between hidden md:flex relative overflow-hidden">
          <div className="relative z-10 mb-10">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-8 h-8 rounded-lg bg-hbdIndigo flex items-center justify-center">
                <span className="text-white text-lg font-bold">H</span>
              </div>
              <span className="text-xl font-extrabold font-mono text-white">HBD</span>
            </div>
            <div className="text-xs text-slate-400">Stock Market Herding Behavior Detector</div>
          </div>

          <div className="relative z-10">
            <h2 className="text-3xl font-extrabold mb-8 tracking-tight text-white">
              Research <span className="text-hbdIndigo">Portal</span>
            </h2>
            <ul className="space-y-5 text-slate-300 font-medium text-sm">
              <li className="flex items-center gap-3">
                <Radio size={16} className="text-hbdIndigo flex-shrink-0" />
                CSAD &amp; CSSD dispersion analysis
              </li>
              <li className="flex items-center gap-3">
                <LineChart size={16} className="text-hbdIndigo flex-shrink-0" />
                K-Means &amp; GMM regime clustering
              </li>
              <li className="flex items-center gap-3">
                <Lightbulb size={16} className="text-hbdIndigo flex-shrink-0" />
                Rolling 252-day HAC herding tests
              </li>
              <li className="flex items-center gap-3">
                <History size={16} className="text-hbdIndigo flex-shrink-0" />
                Historical high-dispersion event lookup
              </li>
              <li className="flex items-center gap-3">
                <ShieldCheck size={16} className="text-hbdIndigo flex-shrink-0" />
                Academic S&amp;P 500 research tool
              </li>
            </ul>
          </div>

          <blockquote className="relative z-10 italic text-slate-400 border-l-2 border-hbdIndigo pl-4 mt-12 text-sm leading-relaxed">
            &ldquo;In markets, when many think alike, the risk of being wrong together is high.&rdquo;
          </blockquote>
        </div>

        {/* Right Panel */}
        <div className="bg-hbdCard p-10 flex flex-col justify-center space-y-6">
          <div>
            <div className="w-12 h-12 rounded-xl bg-hbdIndigo/10 border border-hbdIndigo/30 flex items-center justify-center mb-4">
              <ShieldCheck className="text-hbdIndigo" size={22} />
            </div>
            <h1 className="text-3xl font-bold text-white mb-2">Login (Prototype)</h1>
            <p className="text-slate-400 text-sm">
              UI prototype only — authentication is not implemented in this module.
            </p>
          </div>

          <div className="bg-hbdAmber/10 border border-hbdAmber/30 rounded-lg p-3 text-xs text-slate-300">
            <strong className="text-hbdAmber">Prototype Notice:</strong> Clicking Continue navigates directly to the research dashboard without validating credentials or creating a session.
          </div>

          <form className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-300">Email (Disabled in Prototype)</label>
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="email"
                  disabled
                  placeholder="Prototype only"
                  className="bg-hbdDark border border-hbdBorder rounded-lg pl-10 px-4 py-2.5 w-full text-slate-500 placeholder-slate-600 cursor-not-allowed"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-300">Password (Disabled in Prototype)</label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="password"
                  disabled
                  placeholder="••••••••"
                  className="bg-hbdDark border border-hbdBorder rounded-lg pl-10 pr-4 py-2.5 w-full text-slate-500 placeholder-slate-600 cursor-not-allowed"
                />
              </div>
            </div>

            <div className="pt-2">
              <Link href="/dashboard" className="w-full block">
                <button
                  type="button"
                  className="w-full bg-hbdIndigo hover:bg-indigo-500 text-white font-semibold py-2.5 rounded-lg transition-colors shadow-lg shadow-indigo-500/20 cursor-pointer"
                >
                  Continue to Dashboard (No Auth)
                </button>
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
