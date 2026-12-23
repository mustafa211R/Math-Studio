import React from 'react';
import { X, TrendingUp, Shapes, Grid3X3, Box, Plus } from 'lucide-react';
import { useI18n } from '../i18n';

export type InsertChoice =
  | { kind: 'plot'; snippet: string }
  | { kind: 'drawing' }
  | { kind: 'matrix'; snippet: string }
  | { kind: 'shape3d'; snippet: string };

interface InsertObjectModalProps {
  onSelect: (choice: InsertChoice) => void;
  onClose: () => void;
}

/**
 * Opened from the top toolbar "Graph / Plot" button.
 * Asks what the user wants to insert into the editor: a function plot,
 * an interactive geometric drawing (opens Word-style Drawing Studio),
 * a matrix / multidimensional tensor, or a 3D solid / surface.
 */
export const InsertObjectModal: React.FC<InsertObjectModalProps> = ({
  onSelect,
  onClose,
}) => {
  const { lang } = useI18n();
  const isAr = lang === 'ar';

  const cards: {
    id: string;
    icon: React.ReactNode;
    title: string;
    desc: string;
    accent: string;
    action: () => void;
  }[] = [
    {
      id: 'drawing',
      icon: <Shapes size={22} />,
      title: isAr ? 'شكل هندسي / لوحة الرسم' : 'Geometric Shape / Drawing Studio',
      desc: isAr
        ? 'افتح لوحة رسم مثل Word لإضافة نقاط وخطوط وألوان وتسميات وربطها بالمتغيرات وتحويلها إلى 3D.'
        : 'Open a Word-style drawing panel to plot points, draw lines, pick colors, label & link variables, and extrude to 3D.',
      accent: '#38bdf8',
      action: () => onSelect({ kind: 'drawing' }),
    },
    {
      id: 'plot',
      icon: <TrendingUp size={22} />,
      title: isAr ? 'رسم دالة بيانية (2D)' : 'Function Graph (2D Curve)',
      desc: isAr
        ? 'أدرج منحنى تفاعلي مثل y = x² - 4 أو sin(x) مباشرة داخل المحرر.'
        : 'Insert an interactive curve plot directly inside the editor next to your equations.',
      accent: '#4ade80',
      action: () => onSelect({ kind: 'plot', snippet: '\nplot x^2 - 4, x = -4..4\n' }),
    },
    {
      id: 'matrix',
      icon: <Grid3X3 size={22} />,
      title: isAr ? 'مصفوفة / مصفوفة متعددة الأبعاد' : 'Matrix / Multidimensional Array',
      desc: isAr
        ? 'أدرج مصفوفات بأي عدد من الصفوف والأعمدة، أو موترات ثلاثية ورباعية الأبعاد قابلة للتعديل.'
        : 'Insert matrices of arbitrary row and column counts, or editable 3D/4D tensors.',
      accent: '#a78bfa',
      action: () =>
        onSelect({
          kind: 'matrix',
          snippet: '\nM = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]]\nT = [[[[1, 2], [3, 4]], [[5, 6], [7, 8]]], [[[9, 10], [11, 12]], [[13, 14], [15, 16]]]]\n',
        }),
    },
    {
      id: 'shape3d',
      icon: <Box size={22} />,
      title: isAr ? 'مجسم أو سطح ثلاثي الأبعاد' : '3D Solid / Surface',
      desc: isAr
        ? 'أدرج مكعب أو كرة أو سطح ثلاثي الأبعاد z = f(x, y) داخل المحرر مباشرة.'
        : 'Insert an interactive 3D cube, sphere, cylinder, or mathematical surface directly inside the editor.',
      accent: '#fb923c',
      action: () =>
        onSelect({
          kind: 'shape3d',
          snippet: '\nsurface3d(sin(sqrt(x^2 + y^2)), -6..6)\n',
        }),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'إدراج رسم أو عنصر' : 'Insert Graph or Element'}
    >
      <div
        className="w-full max-w-[600px] rounded-[8px] border shadow-2xl overflow-hidden flex flex-col"
        style={{
          backgroundColor: 'var(--ide-bg-sidebar)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-11 shrink-0 flex items-center justify-between px-4 border-b"
          style={{ borderColor: 'var(--ide-border)' }}
        >
          <div className="flex items-center gap-2">
            <Plus size={16} style={{ color: 'var(--ide-accent)' }} />
            <h2 className="text-[13.5px] font-semibold" style={{ color: 'var(--ide-text-bright)' }}>
              {isAr ? 'ماذا تريد أن تضيف إلى المحرر؟' : 'What would you like to add?'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {cards.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                c.action();
                onClose();
              }}
              className="text-start p-3.5 rounded-[6px] border cursor-pointer hover:border-[#007fd4] transition-all flex flex-col gap-2"
              style={{
                backgroundColor: 'var(--ide-bg-editor)',
                borderColor: 'var(--ide-border)',
              }}
            >
              <div
                className="w-9 h-9 rounded-[5px] flex items-center justify-center"
                style={{ backgroundColor: `${c.accent}22`, color: c.accent }}
              >
                {c.icon}
              </div>
              <div className="text-[13px] font-semibold" style={{ color: 'var(--ide-text-bright)' }}>
                {c.title}
              </div>
              <div className="text-[11.5px] leading-relaxed" style={{ color: 'var(--ide-text-muted)' }}>
                {c.desc}
              </div>
            </button>
          ))}
        </div>

        <div
          className="px-4 pb-3.5 flex flex-wrap items-center gap-1.5 text-[11px]"
          style={{ color: 'var(--ide-text-muted)' }}
        >
          <span className="me-1">{isAr ? 'إدراج سريع:' : 'Quick insert:'}</span>
          {[
            { label: isAr ? 'مكعب 3D' : 'Cube 3D', snippet: '\ncube3d(3)\n' },
            { label: isAr ? 'كرة 3D' : 'Sphere 3D', snippet: '\nsphere3d(2.5)\n' },
            { label: isAr ? 'أسطوانة 3D' : 'Cylinder 3D', snippet: '\ncylinder3d(2, 4)\n' },
            { label: isAr ? 'مصفوفة 3D' : '3D Tensor', snippet: '\nT = tensor([[[1, 2], [3, 4]], [[5, 6], [7, 8]]])\nshape(T)\n' },
          ].map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={() => {
                onSelect({ kind: q.label.includes('Tensor') || q.label.includes('مصفوفة') ? 'matrix' : 'shape3d', snippet: q.snippet });
                onClose();
              }}
              className="px-2 py-0.5 rounded-[3px] border cursor-pointer hover:border-[#007fd4]"
              style={{ borderColor: 'var(--ide-border)', color: 'var(--ide-text-primary)' }}
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
