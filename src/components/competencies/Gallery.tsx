import type { CompetencyFile } from '../../../shared/types';
import { photoUrl } from '../../lib/api';

/** Фото страницы компетенции, которые прикрепил эксперт. Открываются целиком в новой вкладке. */
export function Gallery({ competencyId, photos }: { competencyId: string; photos: CompetencyFile[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {photos.map((p) => (
        <li key={p.id}>
          <a href={photoUrl(competencyId, p.id)} target="_blank" rel="noopener noreferrer" className="group block overflow-hidden rounded-2xl bg-[#eef3ff]">
            <img
              src={photoUrl(competencyId, p.id)}
              alt={p.description || p.name}
              loading="lazy"
              className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          </a>
          {p.description && <p className="mt-1.5 break-words text-sm text-muted">{p.description}</p>}
        </li>
      ))}
    </ul>
  );
}
