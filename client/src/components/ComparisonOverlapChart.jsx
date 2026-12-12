import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export default function ComparisonOverlapChart({ phenotypes }) {
  const data = (phenotypes || []).map((item) => ({
    name: item.disease.name.length > 22
      ? `${item.disease.name.slice(0, 21)}…`
      : item.disease.name,
    phenotypes: (item.associations || []).length,
  }));
  if (!data.length) return null;

  return (
    <section className="mapping-chart-card" aria-label="Returned direct phenotype association counts">
      <div>
        <h2>Returned phenotype coverage</h2>
        <p>
          Counts are the number of direct association records returned by Monarch for each disease.
          They are coverage metrics, not prevalence or clinical frequency.
        </p>
        <p className="chart-source">Source: Monarch Initiative · Direct returned associations</p>
      </div>
      <div className="mapping-chart" role="img" aria-label="Bar chart of returned phenotype counts">
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 55 }}>
            <CartesianGrid stroke="#e4ebe8" vertical={false} />
            <XAxis dataKey="name" angle={-28} textAnchor="end" interval={0} tick={{ fill: "#5a6b77", fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fill: "#5a6b77", fontSize: 11 }} />
            <Tooltip cursor={{ fill: "#eff6f4" }} formatter={(value) => [value, "Returned associations"]} />
            <Bar dataKey="phenotypes" fill="#17324d" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
