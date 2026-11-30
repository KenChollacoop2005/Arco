// Bench only: runs posted statements on the D1 binding and returns each meta
export default {
  async fetch(request, env) {
    const { statements } = await request.json();
    const metas = [];
    for (const sql of statements) metas.push((await env.DB.prepare(sql).all()).meta);
    return Response.json(metas);
  },
};
