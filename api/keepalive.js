// ==============================================================================
// LOZADA & PARTNERS SAS - KEEP-ALIVE AUTOMÁTICO DE BASE DE DATOS SUPABASE
// Endpoint: /api/keepalive (Ejecutado diariamente por Vercel Cron)
// Evita que el plan gratuito de Supabase entre en pausa (HTTP 521) tras 7 días
// sin actividad entre convocatorias de selección.
// ==============================================================================
const { querySupabaseAdmin } = require('./_utils');

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  try {
    const rows = await querySupabaseAdmin('pruebas_nomina?select=id&limit=1');
    return res.status(200).json({
      ok: true,
      status: 'ACTIVE_HEALTHY',
      checkedAt: new Date().toISOString(),
      reachable: Array.isArray(rows)
    });
  } catch (err) {
    console.error('Error en /api/keepalive:', err);
    return res.status(503).json({
      ok: false,
      error: 'Base de datos Supabase temporalmente no disponible o en restauración.',
      checkedAt: new Date().toISOString()
    });
  }
};
