import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export default function MappingScoreChart({ results = [] }) {
  const data = results.slice(0, 8).map((match) => ({
    name: match.disease.name.length > 22
      ? `${match.disease.name.slice(0, 21)}…`
      : match.disease.name,
    score: Number(match.score) || 0,
  }));

  if (!data.length) return null;

  return (
    <section className="mapping-chart-card" aria-label="Monarch semantic similarity scores">
      <div>
        <h2>Source similarity scores</h2>
        <p>
          Values are Monarch semantic similarity scores returned for the confirmed phenotype set.
          They are not probabilities or diagnostic risk.
        </p>
        <p className="chart-source">Source: Monarch Initiative · Metric returned by the API</p>
      </div>
      <div className="mapping-chart" role="img" aria-label="Bar chart of source similarity scores">
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 55 }}>
            <CartesianGrid stroke="#e4ebe8" vertical={false} />
            <XAxis dataKey="name" angle={-28} textAnchor="end" interval={0} tick={{ fill: "#5a6b77", fontSize: 11 }} />
            <YAxis tick={{ fill: "#5a6b77", fontSize: 11 }} />
            <Tooltip
              cursor={{ fill: "#eff6f4" }}
              formatter={(value) => [value, "Similarity score"]}
            />
            <Bar dataKey="score" fill="#0f766e" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
