import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AttemptScopeFilter, SubjectBreakdownItem, TrendPoint } from './performanceAnalytics';

interface TrendTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: TrendPoint }>;
}

function TrendTooltip({ active, payload }: TrendTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-[10px] bg-white border border-[#D6DDE6] shadow-md px-3.5 py-2.5 text-[12px] text-[#344052] min-w-[210px]">
      <p className="font-bold text-[#344052]">{point.fullDate}</p>
      <div className="mt-1.5 space-y-1 tabular-nums">
        <p className="flex items-center justify-between gap-4">
          <span className="text-[#526074]">Aproveitamento:</span>
          <span className="font-bold text-[#3B599A]">{point.accuracy}%</span>
        </p>
        <p className="flex items-center justify-between gap-4">
          <span className="text-[#526074]">Questões consideradas:</span>
          <span className="font-semibold text-[#344052]">
            {point.totalQuestions} ({point.correct} acertos · {point.wrong} erros)
          </span>
        </p>
        {point.firstAttemptQuestions > 0 && (
          <p className="flex items-center justify-between gap-4">
            <span className="text-[#526074]">1ª tentativa:</span>
            <span className="font-semibold text-[#344052]">
              {point.firstAttemptAccuracy}% ({point.firstAttemptCorrect}/{point.firstAttemptQuestions})
            </span>
          </p>
        )}
        {point.repeatedQuestions > 0 && (
          <p className="flex items-center justify-between gap-4">
            <span className="text-[#526074]">Repetidas no dia:</span>
            <span className="font-semibold text-[#344052]">{point.repeatedQuestions} questões</span>
          </p>
        )}
      </div>
    </div>
  );
}

interface AccuracyTrendChartProps {
  data: TrendPoint[];
  attemptScope: AttemptScopeFilter;
}

export function AccuracyTrendChart({ data, attemptScope }: AccuracyTrendChartProps) {
  if (data.length === 0) {
    return (
      <div className="h-[260px] flex items-center justify-center rounded-[10px] bg-[#F6F5FA] border border-dashed border-[#D6DDE6] px-4 text-center">
        <p className="text-[13px] text-[#526074]">
          Sem respostas registradas no filtro atual para exibir a evolução.
        </p>
      </div>
    );
  }

  const showFirstAttemptLine =
    attemptScope === 'all' && data.some((d) => d.firstAttemptAccuracy !== null && d.repeatedQuestions > 0);

  return (
    <div className="h-[260px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
          <CartesianGrid stroke="#D6DDE6" strokeDasharray="4 4" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: '#526074', fontSize: 12, fontFamily: 'Nunito Sans, sans-serif' }}
            axisLine={{ stroke: '#D6DDE6' }}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickFormatter={(v) => `${v}%`}
            tick={{ fill: '#526074', fontSize: 12, fontFamily: 'Nunito Sans, sans-serif' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<TrendTooltip />} />
          <Legend
            wrapperStyle={{
              fontSize: '12px',
              fontFamily: 'Nunito Sans, sans-serif',
              color: '#526074',
              paddingTop: '8px',
            }}
          />
          <Line
            type="linear"
            dataKey="accuracy"
            name={
              attemptScope === 'first'
                ? '1ª tentativa (%)'
                : attemptScope === 'repeated'
                  ? 'Repetidas (%)'
                  : 'Aproveitamento geral (%)'
            }
            stroke="#3B599A"
            strokeWidth={2.5}
            dot={{ r: 4, fill: '#3B599A', stroke: '#FFFFFF', strokeWidth: 2 }}
            activeDot={{ r: 6, fill: '#3B599A', stroke: '#FFFFFF', strokeWidth: 2 }}
          />
          {showFirstAttemptLine && (
            <Line
              type="linear"
              dataKey="firstAttemptAccuracy"
              name="Apenas 1ª tentativa (%)"
              stroke="#7C90BC"
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={{ r: 3.5, fill: '#7C90BC', stroke: '#FFFFFF', strokeWidth: 1.5 }}
              connectNulls
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

interface SubjectTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: SubjectBreakdownItem }>;
}

function SubjectTooltip({ active, payload }: SubjectTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-[10px] bg-white border border-[#D6DDE6] shadow-md px-3.5 py-2.5 text-[12px] text-[#344052] min-w-[200px]">
      <p className="font-bold text-[#344052]">
        {item.code} — {item.name}
      </p>
      <div className="mt-1.5 space-y-1 tabular-nums">
        <p className="flex items-center justify-between gap-4">
          <span className="text-[#526074]">Aproveitamento:</span>
          <span className="font-bold text-[#3B599A]">{item.accuracy}%</span>
        </p>
        <p className="flex items-center justify-between gap-4">
          <span className="text-[#526074]">Base considerada:</span>
          <span className="font-semibold text-[#344052]">
            {item.correct}/{item.total} questões
          </span>
        </p>
        {item.firstAttemptTotal > 0 && (
          <p className="flex items-center justify-between gap-4">
            <span className="text-[#526074]">1ª tentativa:</span>
            <span className="font-semibold text-[#344052]">
              {item.firstAttemptAccuracy}% ({item.firstAttemptCorrect}/{item.firstAttemptTotal})
            </span>
          </p>
        )}
        {item.repeatedTotal > 0 && (
          <p className="flex items-center justify-between gap-4">
            <span className="text-[#526074]">Repetidas:</span>
            <span className="font-semibold text-[#344052]">
              {item.repeatedCorrect}/{item.repeatedTotal}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}

interface SubjectAccuracyBarChartProps {
  data: SubjectBreakdownItem[];
}

export function SubjectAccuracyBarChart({ data }: SubjectAccuracyBarChartProps) {
  if (data.length === 0) {
    return (
      <div className="h-[250px] flex items-center justify-center rounded-[10px] bg-[#F6F5FA] border border-dashed border-[#D6DDE6] px-4 text-center">
        <p className="text-[13px] text-[#526074]">
          Nenhuma disciplina com questões respondidas neste recorte.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="h-[240px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 4 }} barSize={36}>
            <CartesianGrid stroke="#D6DDE6" strokeDasharray="4 4" vertical={false} />
            <XAxis
              dataKey="code"
              tick={{ fill: '#526074', fontSize: 12, fontWeight: 700, fontFamily: 'Nunito Sans, sans-serif' }}
              axisLine={{ stroke: '#D6DDE6' }}
              tickLine={false}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tickFormatter={(v) => `${v}%`}
              tick={{ fill: '#526074', fontSize: 12, fontFamily: 'Nunito Sans, sans-serif' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<SubjectTooltip />} cursor={{ fill: '#F6F5FA' }} />
            <Bar dataKey="accuracy" name="Aproveitamento (%)" fill="#3B599A" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {data.map((item) => (
          <div
            key={item.subjectId}
            className="rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6]/60 px-3 py-2 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <p className="text-[12px] font-bold text-[#344052] truncate">{item.code}</p>
              <p className="text-[11px] text-[#526074] truncate">{item.name}</p>
            </div>
            <div className="text-right shrink-0 tabular-nums">
              <p className="text-[13px] font-extrabold text-[#3B599A]">{item.accuracy}%</p>
              <p className="text-[11px] text-[#526074]">
                {item.correct}/{item.total} q.
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface DistributionSlice {
  name: string;
  value: number;
  color: string;
  pct: number;
}

interface DistributionTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: DistributionSlice }>;
}

function DistributionTooltip({ active, payload }: DistributionTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const slice = payload[0]?.payload;
  if (!slice) return null;

  return (
    <div className="rounded-[10px] bg-white border border-[#D6DDE6] shadow-md px-3 py-2 text-[12px] text-[#344052] tabular-nums">
      <p className="font-bold">{slice.name}</p>
      <p className="text-[#526074] mt-0.5">
        {slice.value} {slice.value === 1 ? 'questão' : 'questões'} ({slice.pct}%)
      </p>
    </div>
  );
}

interface HitsErrorsDistributionChartProps {
  correct: number;
  wrong: number;
  total: number;
}

export function HitsErrorsDistributionChart({
  correct,
  wrong,
  total,
}: HitsErrorsDistributionChartProps) {
  if (total === 0) {
    return (
      <div className="h-[260px] flex items-center justify-center rounded-[10px] bg-[#F6F5FA] border border-dashed border-[#D6DDE6] px-4 text-center">
        <p className="text-[13px] text-[#526074]">
          Sem questões respondidas neste recorte para distribuir acertos e erros.
        </p>
      </div>
    );
  }

  const correctPct = Math.round((correct / total) * 100);
  const wrongPct = Math.round((wrong / total) * 100);

  const slices: DistributionSlice[] = [
    { name: 'Acertos', value: correct, color: '#3B599A', pct: correctPct },
    { name: 'Erros', value: wrong, color: '#F08B94', pct: wrongPct },
  ];

  const nonZeroSlices = slices.filter((s) => s.value > 0);

  return (
    <div className="flex flex-col justify-between h-full gap-4">
      <div className="relative h-[190px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={nonZeroSlices}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={56}
              outerRadius={80}
              paddingAngle={nonZeroSlices.length > 1 ? 3 : 0}
              stroke="none"
            >
              {nonZeroSlices.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip content={<DistributionTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[22px] font-extrabold text-[#344052] tabular-nums leading-none">
            {correctPct}%
          </span>
          <span className="text-[11px] font-semibold text-[#526074] mt-1 tabular-nums">
            {total} {total === 1 ? 'questão' : 'questões'}
          </span>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between rounded-[10px] bg-[#F6F5FA] px-3.5 py-2 text-[13px]">
          <span className="flex items-center gap-2 font-semibold text-[#344052]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#3B599A] shrink-0" />
            Acertos
          </span>
          <span className="font-bold text-[#344052] tabular-nums">
            {correct} ({correctPct}%)
          </span>
        </div>
        <div className="flex items-center justify-between rounded-[10px] bg-[#F6F5FA] px-3.5 py-2 text-[13px]">
          <span className="flex items-center gap-2 font-semibold text-[#344052]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F08B94] shrink-0" />
            Erros
          </span>
          <span className="font-bold text-[#A52F48] tabular-nums">
            {wrong} ({wrongPct}%)
          </span>
        </div>
      </div>
    </div>
  );
}
