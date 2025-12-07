const express = require('express');
const path = require('path');
const { Resend } = require('resend');

const app = express();
const PORT = 3000;

// -------- INTEGRAÇÃO EXTERNA: RESEND (E-MAIL) --------
const resend = new Resend(process.env.RESEND_API_KEY);

if (!process.env.RESEND_API_KEY) {
  console.warn('⚠ RESEND_API_KEY não definida. E-mails não serão enviados.');
} else {
  console.log('✅ Integração com Resend configurada.');
}
// -----------------------------------------------------

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// "Banco" em memória
let incidents = [];
let nextId = 1;

// ---------------------------------------------------------------------
// 1) Relato de incêndio via formulário (front-end)
//     POST /api/incendios
// ---------------------------------------------------------------------
app.post('/api/incendios', async (req, res) => {
  const { local, intensidade, descricao, contato } = req.body;

  if (!local || !intensidade) {
    return res.status(400).json({
      ok: false,
      message: 'Campos obrigatórios: local e intensidade.'
    });
  }

  const incidente = {
    id: nextId++,
    origem: 'formulario',
    local,
    intensidade,
    descricao: descricao || '',
    contato: contato || '',
    dataHora: new Date().toISOString()
  };

  incidents.push(incidente);
  console.log('🔥 Incêndio reportado pelo formulário:', incidente);

  // -------- ENVIO DE E-MAIL AUTOMÁTICO --------
  if (contato && process.env.RESEND_API_KEY) {
    try {
      const subject = 'Seu relato de incêndio foi recebido';

      const html = `
        <p>Olá,</p>
        <p>Recebemos o seu relato de incêndio no local:<br>
        <strong>${local}</strong></p>

        <p><strong>Intensidade informada:</strong> ${intensidade}</p>

        <p style="margin-top:10px;">
          ✅ Seu relato foi registrado com sucesso e
          <strong>um caminhão de bombeiro já está a caminho do local informado.</strong>
        </p>

        <p style="margin-top:10px;"><strong>Enquanto isso, siga estas orientações de segurança:</strong></p>
        <ol>
          <li><strong>Afaste-se</strong> da área do fogo e da fumaça. Não tente combater o incêndio se não tiver treinamento.</li>
          <li>Mantenha as <strong>rotas de fuga desobstruídas</strong> e ajude crianças, idosos e pessoas com mobilidade reduzida.</li>
          <li><strong>Não use elevadores</strong>, apenas escadas.</li>
          <li>Se houver muita fumaça:
            <ul>
              <li>Mantenha-se próximo ao chão.</li>
              <li>Proteja nariz e boca com um pano úmido.</li>
            </ul>
          </li>
          <li>Se puder, desligue com segurança a <strong>energia elétrica</strong> e o <strong>gás</strong> do local.</li>
          <li><strong>Ligue 193</strong> (Corpo de Bombeiros) e siga as orientações.</li>
          <li>Não retorne ao local até a liberação das autoridades.</li>
        </ol>

        <p>Este é um e-mail automático de confirmação de recebimento.</p>
        <p>Central de Relatos de Incêndios</p>
      `;

      await resend.emails.send({
        from: 'Central Incêndios <onboarding@resend.dev>',
        to: contato,
        subject,
        html
      });

      console.log(`📧 E-mail enviado para ${contato}`);
    } catch (err) {
      console.error('Erro ao enviar e-mail via Resend:', err.message);
    }
  }
  // ---------------------------------------------

  return res.json({
    ok: true,
    message: contato
      ? 'Relato registrado e e-mail enviado (se possível).'
      : 'Relato registrado com sucesso.',
    incidente
  });
});

// ---------------------------------------------------------------------
// 2) Webhook externo de incêndio
//     POST /webhook/incendio
// ---------------------------------------------------------------------
app.post('/webhook/incendio', (req, res) => {
  const { origemSistema, cidade, bairro, intensidade, detalhes } = req.body;

  const local = `${cidade || 'Cidade não informada'} - ${bairro || 'Bairro não informado'}`;

  const incidente = {
    id: nextId++,
    origem: `webhook (${origemSistema || 'sistema_desconhecido'})`,
    local,
    intensidade: intensidade || 'DESCONHECIDA',
    descricao: detalhes || '',
    contato: '',
    dataHora: new Date().toISOString()
  };

  incidents.push(incidente);
  console.log('📡 Webhook de incêndio recebido:', incidente);

  return res.json({
    ok: true,
    message: 'Webhook de incêndio recebido e registrado.',
    incidente
  });
});

// ---------------------------------------------------------------------
// 3) Listar incidentes
//     GET /api/incendios
// ---------------------------------------------------------------------
app.get('/api/incendios', (req, res) => {
  const ordenados = [...incidents].sort(
    (a, b) => new Date(b.dataHora) - new Date(a.dataHora)
  );

  return res.json({
    ok: true,
    total: ordenados.length,
    incidents: ordenados
  });
});

// ---------------------------------------------------------------------

app.listen(PORT, () => {
  console.log(`🔥 Plataforma de Incêndios rodando em http://localhost:${PORT}`);
});
