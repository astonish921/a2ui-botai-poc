// src/customCharts.jsx
//
// 自定义 A2UI 图表组件，基于 @boteai/a2ui-custom-kit + recharts。
// 使用 defineComponentApi + createReactComponent 注册，与 Preset 组件同架构。
// 包含：PresetLineChart（折线图）、PresetAreaChart（面积图）、PresetRadarChart（雷达图）

import { useMemo } from 'react';
import {
  LineChart, Line, AreaChart, Area, RadarChart, Radar,
  CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
  PolarGrid, PolarAngleAxis, PolarRadiusAxis, Legend,
} from 'recharts';
import { z } from 'zod';
import {
  defineComponentApi,
  defineRegistryEntry,
  mergeRegistryEntries,
  createReactComponent,
  ensureComponentStyles,
  resolveBoundValueRaw,
  DynamicValueSchema,
} from '@boteai/a2ui-custom-kit';

// ─── 工具函数 ───

function parseData(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch { /* ignore */ }
  }
  return [];
}

const CHART_STYLE = `
  .custom-line-chart, .custom-area-chart, .custom-radar-chart {
    width: 100%;
    min-height: 200px;
    box-sizing: border-box;
  }
  .custom-line-chart > div, .custom-area-chart > div, .custom-radar-chart > div {
    width: 100% !important;
    height: 200px !important;
  }
`;

// ════════ PresetLineChart 折线图 ════════

const LineChartApi = defineComponentApi({
  name: 'PresetLineChart',
  shape: {
    /** 数据：Array<{ label: string, value: number }> */
    data: DynamicValueSchema,
    /** 线条颜色 */
    color: z.string().optional(),
    /** Y 轴数值前缀 */
    valuePrefix: z.string().optional(),
    /** Y 轴数值后缀 */
    valueSuffix: z.string().optional(),
    /** 是否平滑曲线 */
    smooth: z.boolean().optional(),
    /** 是否显示网格 */
    showGrid: z.boolean().optional(),
  },
});

function LineChartWidget({ data = [], color = '#3b82f6', valuePrefix = '', valueSuffix = '', smooth = false, showGrid = true, className }) {
  const chartData = useMemo(
    () => data.map((item) => ({ label: item.label || 'Unknown', value: Number(item.value) || 0 })),
    [data]
  );
  const formatValue = (v) => v == null ? '' : `${valuePrefix}${v}${valueSuffix}`;
  if (chartData.length === 0) return null;
  return (
    <div className={className} style={{ width: '100%', height: 200 }}>
      <ResponsiveContainer>
        <LineChart data={chartData}>
          {showGrid && <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />}
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b7280' }} />
          <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} tickFormatter={formatValue} />
          <Tooltip formatter={(v) => formatValue(v)} />
          <Line
            type={smooth ? 'monotone' : 'linear'}
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            dot={{ r: 4, fill: color }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function LineChartHost({ host, apiProps }) {
  const data = useMemo(() => parseData(resolveBoundValueRaw(host, apiProps.data)), [host, apiProps.data]);
  const color = apiProps.color || '#3b82f6';
  const valuePrefix = apiProps.valuePrefix || '';
  const valueSuffix = apiProps.valueSuffix || '';
  const smooth = apiProps.smooth ?? false;
  const showGrid = apiProps.showGrid ?? true;
  return (
    <LineChartWidget
      data={data} color={color} valuePrefix={valuePrefix} valueSuffix={valueSuffix}
      smooth={smooth} showGrid={showGrid}
    />
  );
}

const LineChartElement = createReactComponent(LineChartApi, ({ props, host }) => {
  ensureComponentStyles(host, 'custom-line-chart', CHART_STYLE);
  return <LineChartHost host={host} apiProps={props} />;
});

const lineChartRegistry = defineRegistryEntry(LineChartApi, LineChartElement);

// ════════ PresetAreaChart 面积图 ════════

const AreaChartApi = defineComponentApi({
  name: 'PresetAreaChart',
  shape: {
    data: DynamicValueSchema,
    color: z.string().optional(),
    valuePrefix: z.string().optional(),
    valueSuffix: z.string().optional(),
    smooth: z.boolean().optional(),
  },
});

function AreaChartWidget({ data = [], color = '#3b82f6', valuePrefix = '', valueSuffix = '', smooth = true, className }) {
  const chartData = useMemo(
    () => data.map((item) => ({ label: item.label || 'Unknown', value: Number(item.value) || 0 })),
    [data]
  );
  const formatValue = (v) => v == null ? '' : `${valuePrefix}${v}${valueSuffix}`;
  if (chartData.length === 0) return null;
  // 构建渐变 ID（避免冲突）
  const gradId = `areaGrad-${color.replace('#', '')}`;
  return (
    <div className={className} style={{ width: '100%', height: 200 }}>
      <ResponsiveContainer>
        <AreaChart data={chartData}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.4} />
              <stop offset="100%" stopColor={color} stopOpacity={0.05} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b7280' }} />
          <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} tickFormatter={formatValue} />
          <Tooltip formatter={(v) => formatValue(v)} />
          <Area
            type={smooth ? 'monotone' : 'linear'}
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            fill={`url(#${gradId})`}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function AreaChartHost({ host, apiProps }) {
  const data = useMemo(() => parseData(resolveBoundValueRaw(host, apiProps.data)), [host, apiProps.data]);
  const color = apiProps.color || '#3b82f6';
  const valuePrefix = apiProps.valuePrefix || '';
  const valueSuffix = apiProps.valueSuffix || '';
  const smooth = apiProps.smooth ?? true;
  return <AreaChartWidget data={data} color={color} valuePrefix={valuePrefix} valueSuffix={valueSuffix} smooth={smooth} />;
}

const AreaChartElement = createReactComponent(AreaChartApi, ({ props, host }) => {
  ensureComponentStyles(host, 'custom-area-chart', CHART_STYLE);
  return <AreaChartHost host={host} apiProps={props} />;
});

const areaChartRegistry = defineRegistryEntry(AreaChartApi, AreaChartElement);

// ════════ PresetRadarChart 雷达图 ════════

const RadarChartApi = defineComponentApi({
  name: 'PresetRadarChart',
  shape: {
    /** 数据：Array<{ label: string, value: number }> */
    data: DynamicValueSchema,
    /** 线条颜色 */
    color: z.string().optional(),
    /** 最大值（默认取数据最大值） */
    max: z.number().optional(),
  },
});

function RadarChartWidget({ data = [], color = '#3b82f6', max, className }) {
  const chartData = useMemo(
    () => data.map((item) => ({ label: item.label || 'Unknown', value: Number(item.value) || 0 })),
    [data]
  );
  const domainMax = useMemo(() => {
    if (max != null) return max;
    return Math.max(...chartData.map((d) => d.value), 1) * 1.2;
  }, [chartData, max]);
  if (chartData.length === 0) return null;
  return (
    <div className={className} style={{ width: '100%', height: 280 }}>
      <ResponsiveContainer>
        <RadarChart data={chartData} outerRadius="70%">
          <PolarGrid stroke="#e5e7eb" />
          <PolarAngleAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b7280' }} />
          <PolarRadiusAxis domain={[0, domainMax]} tick={{ fontSize: 10, fill: '#9ca3af' }} />
          <Radar dataKey="value" stroke={color} fill={color} fillOpacity={0.3} strokeWidth={2} />
          <Tooltip />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}

function RadarChartHost({ host, apiProps }) {
  const data = useMemo(() => parseData(resolveBoundValueRaw(host, apiProps.data)), [host, apiProps.data]);
  const color = apiProps.color || '#8b5cf6';
  const max = apiProps.max;
  return <RadarChartWidget data={data} color={color} max={max} />;
}

const RadarChartElement = createReactComponent(RadarChartApi, ({ props, host }) => {
  ensureComponentStyles(host, 'custom-radar-chart', CHART_STYLE);
  return <RadarChartHost host={host} apiProps={props} />;
});

const radarChartRegistry = defineRegistryEntry(RadarChartApi, RadarChartElement);

// ════════ 合并导出 ════════

export const customChartRegistry = mergeRegistryEntries(
  lineChartRegistry,
  areaChartRegistry,
  radarChartRegistry,
);
