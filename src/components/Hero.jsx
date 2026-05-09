export default function Hero({ total }) {
  return (
    <div className="relative overflow-hidden text-white" style={{ background: 'linear-gradient(135deg, #4338CA 0%, #6366F1 50%, #06B6D4 100%)' }}>
      {/* Blur blobs */}
      <div className="absolute inset-0 opacity-15">
        <div className="absolute top-8 left-16 w-64 h-64 rounded-full bg-white blur-3xl" />
        <div className="absolute bottom-4 right-24 w-48 h-48 rounded-full bg-cyan-300 blur-3xl" />
      </div>
      {/* Noise texture overlay */}
      <div
        className="absolute inset-0 opacity-[0.035]"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
          backgroundSize: '200px 200px',
        }}
      />
      <div className="relative max-w-5xl mx-auto px-6 py-14">
        <p className="text-cyan-200/80 text-xs font-medium tracking-[0.2em] uppercase mb-3">
          Clinical Seminar Portal
        </p>
        <div className="inline-flex items-center gap-2 bg-white/15 backdrop-blur-md border border-white/25 px-4 py-1.5 rounded-full text-sm font-medium mb-5 shadow-sm">
          <span className="w-2 h-2 bg-cyan-300 rounded-full animate-pulse" />
          {total}件のセミナーを掲載中
        </div>
        <h1 className="text-3xl md:text-5xl font-extrabold leading-tight mb-4 tracking-tight">
          来月・再来月の<br />
          <span className="text-cyan-200">外部セミナー整理</span>
        </h1>
        <p className="text-blue-100 text-base md:text-lg max-w-xl leading-relaxed">
          業務量を見て、少し参加できそうなタイミングがありそうでしたら、<br className="hidden md:block" />
          関心のあるテーマがないか眺めてみてください。
        </p>
      </div>
    </div>
  )
}
