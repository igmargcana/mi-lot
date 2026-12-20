"use client";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney } from "@/lib/format";

type Daily = { day: string; registrations: number; tickets: number; revenue: number };

const axis = { fontSize: 11, fill: "var(--muted-foreground)" };
const shortDay = (d: string) => d.slice(5).replace("-", "/");

export function RegistrationsChart({ data, label }: { data: Daily[]; label: string }) {
  return (
    <div className="h-56" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: -20, right: 8, top: 8 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="day" tickFormatter={shortDay} tick={axis} interval="preserveStartEnd" />
          <YAxis allowDecimals={false} tick={axis} />
          <Tooltip cursor={{ fill: "var(--muted)" }} contentStyle={{ background: "var(--card)", border: "1px solid var(--border)" }} />
          <Bar dataKey="tickets" fill="#c9a227" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function RevenueChart({ data, label }: { data: Daily[]; label: string }) {
  return (
    <div className="h-56" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ left: -10, right: 8, top: 8 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="day" tickFormatter={shortDay} tick={axis} interval="preserveStartEnd" />
          <YAxis tick={axis} />
          <Tooltip
            formatter={(v) => formatMoney(Number(v))}
            contentStyle={{ background: "var(--card)", border: "1px solid var(--border)" }}
          />
          <Line type="monotone" dataKey="revenue" stroke="#0f9d6b" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

const STATUS_COLORS: Record<string, string> = {
  pending: "#f59e0b",
  partially_paid: "#fb923c",
  paid: "#0f9d6b",
  cancelled: "#94a3b8",
  refunded: "#ef4444",
};

export function PaymentStatusChart({ data, label }: { data: { status: string; label: string; count: number }[]; label: string }) {
  const filled = data.filter((d) => d.count > 0);
  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row">
      <div className="h-44 w-44" role="img" aria-label={label}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={filled} dataKey="count" nameKey="label" innerRadius={45} outerRadius={70} paddingAngle={2}>
              {filled.map((d) => (
                <Cell key={d.status} fill={STATUS_COLORS[d.status]} />
              ))}
            </Pie>
            <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)" }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="space-y-1.5 text-sm">
        {data.map((d) => (
          <li key={d.status} className="flex items-center gap-2">
            <span className="size-2.5 rounded-full" style={{ background: STATUS_COLORS[d.status] }} aria-hidden />
            <span className="text-muted-foreground">{d.label}</span>
            <span className="ml-auto pl-4 font-medium tabular-nums">{d.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
