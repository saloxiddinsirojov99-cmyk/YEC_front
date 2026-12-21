import { MapPin } from 'lucide-react';

/**
 * Real showroom data, taken from the existing ContactMap / LocationPicker
 * sources. Coordinates are never guessed.
 *
 * `photo` / `photoAlt` are the two storefront photographs placed in
 * `public/images/branches/`. They are used as crossfading backgrounds; if a
 * file is missing the premium navy gradient below is shown instead.
 */
const BRANCHES = [
  {
    id: 'olim-polvon',
    name: 'Olim Polvon filiali',
    lat: 41.2294433,
    lng: 69.1730268,
    photo: '/images/branches/branch-1.jpg',
    photoAlt: '/images/branches/branch-2.jpg',
  },
  {
    id: 'algoritim',
    name: 'Algoritim filiali',
    lat: 41.2621776,
    lng: 69.147668,
    photo: '/images/branches/branch-2.jpg',
    photoAlt: '/images/branches/branch-1.jpg',
  },
];

type Props = {
  variant?: 'mobile' | 'desktop';
};

export default function BranchLocations({ variant = 'mobile' }: Props) {
  const isDesktop = variant === 'desktop';

  return (
    <div
      className={`relative overflow-hidden bg-[#0f172a] text-white shadow-sm ${
        isDesktop
          ? 'rounded-[2.5rem] p-10 shadow-2xl shadow-slate-950/20 xl:p-12'
          : 'rounded-2xl p-4'
      }`}
    >
      <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-amber-400/10 blur-2xl" />

      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-300">
        <MapPin size={12} /> Filiallarimiz
      </p>
      <h3
        className={`mt-1 font-serif font-bold text-white ${
          isDesktop ? 'text-4xl xl:text-5xl' : 'text-lg'
        }`}
      >
        FILIALLARIMIZ
      </h3>
      <p
        className={`mt-2 text-slate-300 ${
          isDesktop ? 'text-base' : 'text-[11px] leading-relaxed'
        }`}
      >
        Har bir filialimizni xaritada ko&apos;rish uchun kartochkani bosing.
      </p>

      <div
        className={`mt-3 grid grid-cols-2 ${isDesktop ? 'mt-8 gap-6 xl:gap-8' : 'gap-2.5'}`}
      >
        {BRANCHES.map((branch) => (
          <a
            key={branch.id}
            href={`https://www.google.com/maps/dir/?api=1&destination=${branch.lat},${branch.lng}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`${branch.name} - xaritada ko'rish`}
            className={`group relative flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-white/10 bg-[#16233c] transition-all duration-300 hover:border-amber-300/50 hover:shadow-lg hover:shadow-amber-400/10 active:scale-[0.97] ${
              isDesktop
                ? 'min-h-[280px] rounded-2xl p-6 hover:-translate-y-1 hover:scale-[1.01] hover:shadow-2xl hover:shadow-amber-500/10 xl:min-h-[340px] xl:p-8'
                : 'min-h-[112px] p-3'
            }`}
          >
            <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
              <span
                className="branch-photo"
                style={{ backgroundImage: `url(${branch.photo})` }}
              />
              <span
                className="branch-photo branch-photo--alt"
                style={{ backgroundImage: `url(${branch.photoAlt})` }}
              />
              <span
                className={`absolute inset-0 bg-gradient-to-t ${
                  isDesktop
                    ? 'from-[#0b1220]/95 via-[#0f172a]/40 to-transparent'
                    : 'from-[#0b1220]/95 via-[#0f172a]/70 to-[#0f172a]/25'
                }`}
              />
            </span>

            <span
              className={`relative z-10 flex items-center justify-center rounded-full bg-amber-400/15 text-amber-300 transition-colors duration-300 group-hover:bg-amber-400 group-hover:text-slate-950 ${
                isDesktop ? 'h-12 w-12' : 'h-8 w-8'
              }`}
            >
              <MapPin size={isDesktop ? 22 : 15} />
            </span>

            <span className="relative z-10 mt-2 min-w-0">
              <span
                className={`block break-words font-bold leading-tight text-white ${
                  isDesktop ? 'text-lg xl:text-xl' : 'text-[12px]'
                }`}
              >
                {branch.name}
              </span>
              <span
                className={`mt-1 flex items-center gap-1 font-semibold uppercase tracking-wider text-amber-300/90 ${
                  isDesktop
                    ? 'mt-3 w-fit rounded-full bg-amber-400/15 px-3 py-1.5 text-[10px] text-amber-200 transition-colors duration-300 group-hover:bg-amber-400 group-hover:text-slate-950 xl:text-[11px]'
                    : 'text-[9px]'
                }`}
              >
                Xaritada ko&apos;rish
                <span className="transition-transform duration-300 group-hover:translate-x-0.5">
                  &rarr;
                </span>
              </span>
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}
