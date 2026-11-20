// Stickers y figuras decorativas originales, dibujados aquí con trazados.
import { ellipsePath as ellipse, pointsPath, roundedRectPath as box, starPoints } from '../document/vector';
import type { Artwork } from './illustrations';
import { dieCut, fill, line } from './parts';

const ring = (cx: number, cy: number, r: number) => ellipse(cx, cy, r, r);
const FACE = ring(100, 100, 84);
const BURST = pointsPath(starPoints(16, 0.82, 180, 180).map((point) => ({ x: point.x + 10, y: point.y + 10 })));
const HEART = 'M100 176C50 138 20 108 20 70 20 40 44 24 66 24 82 24 94 34 100 46 106 34 118 24 134 24 156 24 180 40 180 70 180 108 150 138 100 176Z';
const CLOUD = 'M56 150a36 36 0 0 1-4-72 52 52 0 0 1 98-14 42 42 0 0 1 2 86Z';
const FLAME = 'M100 12C110 50 158 76 158 124A58 58 0 0 1 42 124C42 96 60 84 66 60 80 70 88 80 90 92 102 72 104 40 100 12Z';
const BOLT = 'M116 8 38 112H92L78 192 162 78H106Z';

export const STICKERS: readonly Artwork[] = [
  {
    id: 'smile',
    width: 200,
    height: 200,
    parts: [dieCut(FACE), fill(FACE, '#FDE047'), fill(ring(72, 82, 10), '#111111'), fill(ring(128, 82, 10), '#111111'), line('M60 118C74 152 126 152 140 118', '#111111', 9)],
  },
  {
    id: 'wink',
    width: 200,
    height: 200,
    parts: [dieCut(FACE), fill(FACE, '#FACC15'), fill(ring(72, 82, 10), '#111111'), line('M114 84C122 74 136 74 144 84', '#111111', 9), line('M62 122C80 148 124 148 140 116', '#111111', 9)],
  },
  {
    id: 'love',
    width: 200,
    height: 200,
    parts: [
      dieCut(FACE),
      fill(FACE, '#FDE047'),
      fill('M72 100C56 88 46 80 46 68 46 58 54 54 60 54 66 54 70 58 72 62 74 58 78 54 84 54 90 54 98 58 98 68 98 80 88 88 72 100Z', '#EF4444'),
      fill('M128 100C112 88 102 80 102 68 102 58 110 54 116 54 122 54 126 58 128 62 130 58 134 54 140 54 146 54 154 58 154 68 154 80 144 88 128 100Z', '#EF4444'),
      fill('M64 120H136C134 150 116 162 100 162S66 150 64 120Z', '#7F1D1D'),
    ],
  },
  {
    id: 'cool',
    width: 200,
    height: 200,
    parts: [
      dieCut(FACE),
      fill(FACE, '#FB923C'),
      fill('M34 74H166V88C160 114 118 116 108 92H92C82 116 40 114 34 88Z', '#111111'),
      line('M72 134C88 146 116 146 132 128', '#111111', 9),
    ],
  },
  {
    id: 'check',
    width: 200,
    height: 200,
    parts: [dieCut(BURST), fill(BURST, '#22C55E'), line('M58 104 88 134 144 70', '#FFFFFF', 18)],
  },
  { id: 'heart', width: 200, height: 200, parts: [dieCut(HEART), fill(HEART, '#F43F5E'), fill('M54 74C54 58 64 50 76 48', '#FECDD3', { fill: null, stroke: '#FECDD3', strokeWidth: 9 })] },
  { id: 'fire', width: 200, height: 200, parts: [dieCut(FLAME), fill(FLAME, '#F97316'), fill('M100 92C104 116 130 126 130 148A30 30 0 0 1 70 148C70 130 96 122 100 92Z', '#FDE047')] },
  {
    id: 'rainbow',
    width: 200,
    height: 140,
    parts: [
      line('M20 130a80 80 0 0 1 160 0', '#FFFFFF', 54, { linecap: 'round' }),
      line('M20 130a80 80 0 0 1 160 0', '#EF4444', 14, { linecap: 'butt' }),
      line('M34 130a66 66 0 0 1 132 0', '#F59E0B', 14, { linecap: 'butt' }),
      line('M48 130a52 52 0 0 1 104 0', '#22C55E', 14, { linecap: 'butt' }),
      line('M62 130a38 38 0 0 1 76 0', '#3B82F6', 14, { linecap: 'butt' }),
    ],
  },
  { id: 'cloud', width: 200, height: 170, parts: [dieCut(CLOUD), fill(CLOUD, '#E0F2FE'), fill(ring(76, 104, 6), '#0F172A'), fill(ring(128, 104, 6), '#0F172A'), line('M92 118C98 126 108 126 114 118', '#0F172A', 6)] },
  { id: 'bolt', width: 200, height: 200, parts: [dieCut(BOLT), fill(BOLT, '#FACC15')] },
  {
    id: 'crown',
    width: 200,
    height: 170,
    parts: [
      dieCut('M22 146 12 54 62 92 100 22 138 92 188 54 178 146Z'),
      fill('M22 146 12 54 62 92 100 22 138 92 188 54 178 146Z', '#F59E0B'),
      fill(box(22, 128, 156, 18, 3), '#D97706'),
      fill(ring(100, 96, 11), '#EF4444'),
      fill(ring(56, 110, 7), '#3B82F6'),
      fill(ring(144, 110, 7), '#22C55E'),
    ],
  },
  {
    id: 'gem',
    width: 200,
    height: 180,
    parts: [
      dieCut('M50 22H150L190 72 100 170 10 72Z'),
      fill('M50 22H150L190 72 100 170 10 72Z', '#22D3EE'),
      fill('M50 22H100L72 72H10Z', '#67E8F9'),
      fill('M150 22H100L128 72H190Z', '#06B6D4'),
      fill('M72 72H128L100 170Z', '#A5F3FC'),
    ],
  },
  {
    id: 'medal',
    width: 180,
    height: 220,
    parts: [
      fill('M50 6H82L106 92H74Z', '#3B82F6'),
      fill('M130 6H98L74 92H106Z', '#EF4444'),
      dieCut(ring(90, 140, 66)),
      fill(ring(90, 140, 66), '#F59E0B'),
      fill(ring(90, 140, 50), '#FBBF24'),
      fill(pointsPath(starPoints(5, 0.5, 66, 66).map((point) => ({ x: point.x + 57, y: point.y + 106 }))), '#FEF3C7'),
    ],
  },
  {
    id: 'pizza',
    width: 200,
    height: 200,
    parts: [
      dieCut('M18 44C70 14 130 14 182 44L100 190Z'),
      fill('M18 44C70 14 130 14 182 44L100 190Z', '#FDE68A'),
      fill('M18 44C70 14 130 14 182 44L172 62C124 36 76 36 28 62Z', '#D97706'),
      fill(ring(84, 72, 13), '#DC2626'),
      fill(ring(128, 88, 12), '#DC2626'),
      fill(ring(98, 124, 11), '#DC2626'),
    ],
  },
  {
    id: 'icecream',
    width: 160,
    height: 220,
    parts: [
      dieCut('M36 112 80 212 124 112A50 50 0 1 0 36 112Z'),
      fill('M36 112 80 212 124 112Z', '#D97706'),
      line('M52 124 84 196M108 124 76 196', '#B45309', 4),
      fill(ring(80, 72, 52), '#F9A8D4'),
      fill('M28 82C44 96 58 88 68 98S94 104 106 94 124 98 132 84L128 118H32Z', '#F472B6'),
    ],
  },
  {
    id: 'donut',
    width: 200,
    height: 200,
    parts: [
      dieCut(ring(100, 100, 84)),
      fill(`${ring(100, 100, 84)}${ring(100, 100, 28)}`, '#D97706', { fillRule: 'evenodd' }),
      fill(`${ring(100, 96, 76)}${ring(100, 98, 30)}`, '#F472B6', { fillRule: 'evenodd' }),
      line('M56 62 66 74M138 54 128 66M154 110 142 110M60 134 72 126M112 150 112 138M44 98 56 96', '#FEF3C7', 7),
      fill(ring(100, 100, 24), '#FFFFFF'),
    ],
  },
  {
    id: 'cactus',
    width: 180,
    height: 220,
    parts: [
      fill(box(52, 162, 76, 50, 6), '#EA580C'),
      fill('M72 170V34a18 18 0 0 1 36 0V170Z', '#22C55E'),
      line('M72 118H52a16 16 0 0 1-16-16V76', '#22C55E', 20),
      line('M108 94h20a16 16 0 0 0 16-16V58', '#16A34A', 20),
      fill(ring(90, 16, 7), '#F472B6'),
    ],
  },
  {
    id: 'cherries',
    width: 200,
    height: 200,
    parts: [
      line('M64 124C70 84 96 44 134 22 142 58 142 90 144 112', '#15803D', 8),
      fill('M134 22C154 8 180 14 192 30 170 44 150 42 134 22Z', '#22C55E'),
      dieCut(ring(62, 148, 40), 10),
      dieCut(ring(144, 150, 40), 10),
      fill(ring(62, 148, 40), '#DC2626'),
      fill(ring(144, 150, 40), '#EF4444'),
      fill(ring(48, 134, 8), '#FECACA'),
      fill(ring(130, 136, 8), '#FEE2E2'),
    ],
  },
  {
    id: 'sparkles',
    width: 200,
    height: 200,
    parts: [
      fill('M84 24C92 72 112 92 160 100 112 108 92 128 84 176 76 128 56 108 8 100 56 92 76 72 84 24Z', '#FACC15'),
      fill('M156 12C160 34 170 44 192 48 170 52 160 62 156 84 152 62 142 52 120 48 142 44 152 34 156 12Z', '#FDE68A'),
      fill('M150 130C153 146 160 153 176 156 160 159 153 166 150 182 147 166 140 159 124 156 140 153 147 146 150 130Z', '#FDE047'),
    ],
  },
];

export const DECORATIONS: readonly Artwork[] = [
  { id: 'blob-a', width: 200, height: 180, parts: [fill('M104 8C146 6 186 30 192 74S172 158 124 170 34 170 14 122 22 30 62 16C76 10 90 8 104 8Z', '#A78BFA')] },
  { id: 'blob-b', width: 200, height: 200, parts: [fill('M60 22C96 2 142 14 170 44S196 120 170 156 92 198 52 174 2 104 14 66 34 36 60 22Z', '#FDA4AF')] },
  { id: 'squiggle', width: 240, height: 60, parts: [line('M8 30C28 2 48 2 68 30S108 58 128 30 168 2 188 30 212 52 232 30', '#7C3AED', 10)] },
  { id: 'wave-band', width: 240, height: 80, parts: [fill('M0 30C40 6 80 54 120 30S200 6 240 30V80H0Z', '#38BDF8')] },
  {
    id: 'dot-field',
    width: 180,
    height: 180,
    parts: [fill(Array.from({ length: 25 }, (_, index) => ring(18 + (index % 5) * 36, 18 + Math.floor(index / 5) * 36, 7)).join(''), '#7C3AED')],
  },
  { id: 'rings', width: 200, height: 200, parts: [line(ring(100, 100, 90), '#7C3AED', 6), line(ring(100, 100, 62), '#A78BFA', 6), line(ring(100, 100, 34), '#DDD6FE', 6)] },
  {
    id: 'sunburst',
    width: 200,
    height: 200,
    parts: [
      line(
        Array.from({ length: 16 }, (_, index) => {
          const angle = (index / 16) * Math.PI * 2;
          const point = (reach: number) => `${(100 + Math.cos(angle) * reach).toFixed(1)} ${(100 + Math.sin(angle) * reach).toFixed(1)}`;
          return `M${point(52)}L${point(94)}`;
        }).join(''),
        '#F59E0B',
        9,
      ),
      fill(ring(100, 100, 40), '#FBBF24'),
    ],
  },
  {
    id: 'leaf-sprig',
    width: 160,
    height: 220,
    parts: [
      line('M80 212C80 150 76 90 92 16', '#15803D', 6),
      fill('M78 168C44 168 26 148 22 120 52 120 74 136 78 168Z', '#22C55E'),
      fill('M80 134C112 134 134 112 138 84 106 84 84 102 80 134Z', '#16A34A'),
      fill('M80 98C50 96 34 76 32 50 60 52 78 70 80 98Z', '#4ADE80'),
      fill('M86 64C110 60 124 42 126 18 102 22 88 40 86 64Z', '#22C55E'),
    ],
  },
  { id: 'brush', width: 260, height: 70, parts: [fill('M6 34C30 12 96 8 150 10S236 8 254 22C258 38 244 44 224 46 240 52 226 62 190 60S72 66 30 58C12 54 18 46 34 46 16 46 2 44 6 34Z', '#F472B6')] },
  { id: 'ribbon', width: 260, height: 90, parts: [fill('M0 26H44V82L22 70 0 82Z', '#6D28D9'), fill('M260 26H216V82L238 70 260 82Z', '#6D28D9'), fill(box(22, 12, 216, 56, 4), '#7C3AED')] },
  { id: 'half-circles', width: 200, height: 120, parts: [fill('M0 120A50 50 0 0 1 100 120Z', '#F97316'), fill('M100 120A50 50 0 0 1 200 120Z', '#FDBA74'), fill('M50 70A50 50 0 0 1 150 70Z', '#FED7AA')] },
  { id: 'spiral', width: 200, height: 200, parts: [line('M100 100C100 88 116 88 118 100S104 126 90 118 72 84 92 72 138 72 144 104 120 160 86 154 42 112 54 72 118 26 158 56', '#7C3AED', 8)] },
  {
    id: 'crosses',
    width: 180,
    height: 180,
    parts: [line('M30 18V48M15 33H45M120 26V56M105 41H135M70 86V116M55 101H85M152 104V134M137 119H167M30 134V164M15 149H45', '#0EA5E9', 8)],
  },
  { id: 'corner', width: 200, height: 200, parts: [fill('M0 0H200C200 40 170 60 130 60S60 90 60 130 40 200 0 200Z', '#7C3AED')] },
  { id: 'swoosh', width: 260, height: 90, parts: [line('M10 74C80 10 170 6 250 40', '#F97316', 12), line('M40 84C100 42 170 36 236 58', '#FDBA74', 7)] },
  { id: 'torn', width: 260, height: 70, parts: [fill('M0 0H260V48L238 40 214 54 192 44 170 58 146 46 122 60 98 46 76 56 52 42 28 54 0 44Z', '#D6D3D1')] },
];
