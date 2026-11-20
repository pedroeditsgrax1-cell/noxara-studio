// Ilustraciones originales, dibujadas aquí con trazados. Nada viene de otra plataforma.
import { ellipsePath as circle, roundedRectPath as box } from '../document/vector';
import { fill, line, type VectorPart } from './parts';

export interface Artwork {
  id: string;
  width: number;
  height: number;
  parts: VectorPart[];
}

const ring = (cx: number, cy: number, r: number) => circle(cx, cy, r, r);

export const ILLUSTRATIONS: readonly Artwork[] = [
  {
    id: 'mountains',
    width: 240,
    height: 180,
    parts: [
      fill(box(0, 0, 240, 180, 16), '#BAE6FD'),
      fill(ring(178, 52, 24), '#FDE047'),
      fill('M0 148 66 50 132 148Z', '#6D28D9'),
      fill('M66 50 86 80 72 74 62 86 50 74Z', '#F5F3FF'),
      fill('M86 148 158 34 240 148Z', '#7C3AED'),
      fill('M158 34 180 68 164 60 152 74 138 64Z', '#F5F3FF'),
      fill('M0 138C50 118 96 150 138 138S214 120 240 134V164a16 16 0 0 1-16 16H16A16 16 0 0 1 0 164Z', '#22C55E'),
    ],
  },
  {
    id: 'city',
    width: 240,
    height: 180,
    parts: [
      fill(box(0, 0, 240, 180, 16), '#1E1B4B'),
      fill(ring(186, 44, 20), '#FDE68A'),
      fill(ring(194, 38, 16), '#1E1B4B'),
      fill('M16 180V84H62V180Z', '#4338CA'),
      fill('M56 180V52H106V180Z', '#6366F1'),
      fill('M100 180V100H140V180Z', '#4338CA'),
      fill('M134 180V64H190V180Z', '#818CF8'),
      fill('M184 180V110H226V180Z', '#4338CA'),
      line('M68 70H94M68 88H94M68 106H94M68 124H94M68 142H94', '#FDE68A', 7, { linecap: 'butt' }),
      line('M146 82H178M146 100H178M146 118H178M146 136H178', '#FEF3C7', 7, { linecap: 'butt' }),
    ],
  },
  {
    id: 'plant',
    width: 160,
    height: 200,
    parts: [
      fill('M80 122C44 112 30 78 34 44 64 52 84 80 80 122Z', '#16A34A'),
      fill('M80 122C116 112 130 78 126 44 96 52 76 80 80 122Z', '#22C55E'),
      fill('M80 124C64 90 66 44 80 14 94 44 96 90 80 124Z', '#4ADE80'),
      fill('M42 122H118L106 192a8 8 0 0 1-8 7H62a8 8 0 0 1-8-7Z', '#EA580C'),
      fill(box(34, 112, 92, 20, 6), '#F97316'),
    ],
  },
  {
    id: 'coffee',
    width: 200,
    height: 200,
    parts: [
      line('M66 58C56 44 76 36 66 18M100 58C90 44 110 36 100 18M134 58C124 44 144 36 134 18', '#A8A29E', 7),
      fill('M36 74H156V128a48 48 0 0 1-48 48H84a48 48 0 0 1-48-48Z', '#7C3AED'),
      line('M156 90h10a22 22 0 0 1 0 44h-16', '#7C3AED', 12),
      fill('M36 74H156V90H36Z', '#5B21B6'),
      fill(box(26, 180, 140, 10, 5), '#D6D3D1'),
    ],
  },
  {
    id: 'laptop',
    width: 240,
    height: 170,
    parts: [
      fill(box(40, 8, 160, 118, 10), '#1F2937'),
      fill(box(50, 18, 140, 98, 4), '#EDE9FE'),
      fill(box(66, 76, 18, 28, 2), '#A78BFA'),
      fill(box(94, 56, 18, 48, 2), '#8B5CF6'),
      fill(box(122, 40, 18, 64, 2), '#7C3AED'),
      fill(box(150, 62, 18, 42, 2), '#A78BFA'),
      fill('M8 134H232L222 156a10 10 0 0 1-9 6H27a10 10 0 0 1-9-6Z', '#9CA3AF'),
      fill(box(100, 134, 40, 8, 4), '#6B7280'),
    ],
  },
  {
    id: 'rocket',
    width: 180,
    height: 220,
    parts: [
      fill('M72 170C60 192 78 208 90 216 102 208 120 192 108 170Z', '#F97316'),
      fill('M80 170C74 184 84 196 90 202 96 196 106 184 100 170Z', '#FDE047'),
      fill('M56 112 22 150 58 156Z', '#DC2626'),
      fill('M124 112 158 150 122 156Z', '#DC2626'),
      fill('M90 6C126 36 136 92 124 170H56C44 92 54 36 90 6Z', '#F5F3FF'),
      fill('M90 6C104 18 114 34 120 52H60C66 34 76 18 90 6Z', '#7C3AED'),
      fill(ring(90, 92, 20), '#7C3AED'),
      fill(ring(90, 92, 13), '#BAE6FD'),
    ],
  },
  {
    id: 'books',
    width: 220,
    height: 170,
    parts: [
      fill(box(20, 128, 180, 32, 5), '#7C3AED'),
      fill(box(36, 136, 150, 8, 2), '#DDD6FE'),
      fill(box(40, 92, 150, 34, 5), '#F97316'),
      fill(box(52, 100, 124, 8, 2), '#FFEDD5'),
      fill(box(28, 58, 160, 32, 5), '#0EA5E9'),
      fill(box(40, 66, 134, 8, 2), '#E0F2FE'),
      fill('M150 10 192 26 178 56 138 40Z', '#22C55E'),
    ],
  },
  {
    id: 'beach',
    width: 240,
    height: 180,
    parts: [
      fill(box(0, 0, 240, 180, 16), '#FEF3C7'),
      fill(ring(66, 56, 30), '#FB923C'),
      fill('M0 108C40 96 80 120 120 108S200 96 240 108V180H0Z', '#0EA5E9'),
      fill('M0 142C50 128 90 150 150 138S220 134 240 142V164a16 16 0 0 1-16 16H16A16 16 0 0 1 0 164Z', '#FDE68A'),
      line('M180 146C176 112 172 84 186 54', '#92400E', 8),
      fill('M186 54C164 40 144 46 134 62 154 56 170 58 186 54Z', '#16A34A'),
      fill('M186 54C206 38 226 44 234 62 214 54 200 58 186 54Z', '#22C55E'),
      fill('M186 54C184 32 196 20 214 18 206 32 198 42 186 54Z', '#16A34A'),
    ],
  },
  {
    id: 'gift',
    width: 200,
    height: 200,
    parts: [
      fill('M100 56C74 22 42 26 46 46 50 62 82 60 100 56Z', '#F43F5E'),
      fill('M100 56C126 22 158 26 154 46 150 62 118 60 100 56Z', '#E11D48'),
      fill(box(32, 104, 136, 86, 6), '#7C3AED'),
      fill(box(22, 62, 156, 44, 6), '#8B5CF6'),
      fill('M86 62H114V190H86Z', '#F43F5E'),
    ],
  },
  {
    id: 'camera',
    width: 220,
    height: 170,
    parts: [
      fill('M76 30 88 12H132L144 30Z', '#4B5563'),
      fill(box(14, 28, 192, 130, 14), '#1F2937'),
      fill(box(14, 54, 192, 20, 0), '#374151'),
      fill(ring(110, 94, 46), '#E5E7EB'),
      fill(ring(110, 94, 36), '#111827'),
      fill(ring(110, 94, 24), '#7C3AED'),
      fill(ring(100, 84, 8), '#DDD6FE'),
      fill(ring(182, 48, 7), '#F43F5E'),
    ],
  },
  {
    id: 'idea',
    width: 200,
    height: 220,
    parts: [
      line('M100 10V30M28 40 44 54M172 40 156 54M8 108H30M170 108H192', '#F59E0B', 9),
      fill('M100 46A62 62 0 0 0 66 160C72 166 74 172 74 180H126C126 172 128 166 134 160A62 62 0 0 0 100 46Z', '#FDE047'),
      line('M84 176V132L100 114 116 132V176', '#D97706', 5),
      fill(box(72, 182, 56, 12, 4), '#6B7280'),
      fill(box(78, 196, 44, 12, 5), '#4B5563'),
    ],
  },
  {
    id: 'sailboat',
    width: 220,
    height: 200,
    parts: [
      fill('M108 18V128H34Z', '#F5F3FF'),
      fill('M118 40V128H184Z', '#A78BFA'),
      line('M112 14V134', '#78350F', 6),
      fill('M28 138H192L168 170H52Z', '#7C3AED'),
      fill('M0 168C30 156 60 180 110 168S190 158 220 168V200H0Z', '#38BDF8'),
    ],
  },
  {
    id: 'planet',
    width: 220,
    height: 200,
    parts: [
      fill(ring(110, 100, 58), '#F97316'),
      fill('M56 84C86 92 134 92 164 84 168 94 168 104 166 114 134 124 86 124 54 114 52 104 52 94 56 84Z', '#FDBA74'),
      line('M34 130C10 150 40 160 110 132S210 54 186 70', '#DDD6FE', 8),
      fill(ring(36, 42, 5), '#A78BFA'),
      fill(ring(186, 34, 4), '#A78BFA'),
      fill(ring(196, 152, 6), '#7C3AED'),
      fill(ring(22, 170, 4), '#7C3AED'),
    ],
  },
  {
    id: 'shopping',
    width: 180,
    height: 220,
    parts: [
      line('M56 76V52a34 34 0 0 1 68 0V76', '#5B21B6', 10),
      fill('M22 68H158L170 206a10 10 0 0 1-10 10H20a10 10 0 0 1-10-10Z', '#7C3AED'),
      fill('M22 68H158L160 90H20Z', '#8B5CF6'),
      fill(ring(56, 76, 7), '#EDE9FE'),
      fill(ring(124, 76, 7), '#EDE9FE'),
      line('M66 146 84 164 118 124', '#FFFFFF', 11),
    ],
  },
];
