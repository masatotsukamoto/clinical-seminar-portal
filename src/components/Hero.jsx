export default function Hero({ total }) {
  return (
    <div className="relative overflow-hidden bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 text-white">
      <div className="absolute inset-0 opacity-10">
        <div className="absolute top-8 left-16 w-64 h-64 rounded-full bg-white blur-3xl" />
        <div className="absolute bottom-4 right-24 w-48 h-48 rounded-full bg-cyan-300 blur-3xl" />
      </div>
      <div className="relative max-w-5xl mx-auto px-6 py-14">
        <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-sm px-3 py-1 rounded-full text-sm font-medium mb-5">
          <span className="w-2 h-2 bg-cyan-300 rounded-full animate-pulse" />
          {total}件のセミナーを掲載中
        </div>
        <h1 className="text-3xl md:text-4xl font-bold leading-tight mb-4">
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
