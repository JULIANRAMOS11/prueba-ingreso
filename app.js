/**
 * ==============================================================================
 * LOZADA & PARTNERS SAS - Área de Recursos Humanos
 * Sistema de Evaluación Técnica para Especialista de Nómina con Antifraude Estricto
 * Versión: 2.1.0 (Enterprise Secured & Blindada)
 * ==============================================================================
 */

// ==============================================================================
// 1. CONFIGURACIÓN DE SUPABASE
// ==============================================================================
// Reemplace estas constantes con las de su proyecto de Supabase, o utilice
// el botón de configuración en el Panel de Administración para guardarlas en localStorage.
const DEFAULT_SUPABASE_URL = 'https://uidrncxmggbwnoxcltsd.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_ZzONZA_eAa1O2Df5CVJh1g_YvADbdBT';

const SUPABASE_CONFIG = {
  url: localStorage.getItem('LP_SUPABASE_URL') || DEFAULT_SUPABASE_URL,
  anonKey: localStorage.getItem('LP_SUPABASE_KEY') || DEFAULT_SUPABASE_ANON_KEY
};

let supabaseClient = null;

function initSupabase() {
  if (window.supabase && SUPABASE_CONFIG.url && SUPABASE_CONFIG.anonKey &&
      !SUPABASE_CONFIG.url.includes('YOUR_PROJECT_ID')) {
    try {
      supabaseClient = window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey);
      console.log('✅ Supabase inicializado correctamente.');
      return true;
    } catch (err) {
      console.error('Error al inicializar cliente Supabase:', err);
      return false;
    }
  } else {
    console.warn('⚠️ Credenciales de Supabase no configuradas o con valores por defecto.');
    return false;
  }
}

// Fallback de almacenamiento local para pruebas rápidas si Supabase no está conectado
const LocalStorageDB = {
  TABLE_KEY: 'LP_PRUEBAS_NOMINA_MOCK',
  getAll() {
    try {
      const data = localStorage.getItem(this.TABLE_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  },
  saveAll(records) {
    localStorage.setItem(this.TABLE_KEY, JSON.stringify(records));
  },
  findByCedula(cedula) {
    const records = this.getAll();
    return records.find(r => r.cedula === cedula) || null;
  },
  insert(record) {
    const records = this.getAll();
    const newRecord = {
      id: crypto.randomUUID ? crypto.randomUUID() : 'rec_' + Date.now(),
      fecha: new Date().toISOString(),
      respuestas: {},
      ...record
    };
    records.unshift(newRecord);
    this.saveAll(records);
    return newRecord;
  },
  updateByCedula(cedula, updates) {
    const records = this.getAll();
    const idx = records.findIndex(r => r.cedula === cedula);
    if (idx !== -1) {
      records[idx] = { ...records[idx], ...updates, fecha_actualizacion: new Date().toISOString() };
      this.saveAll(records);
      return records[idx];
    }
    return null;
  },
  deleteByCedula(cedula) {
    let records = this.getAll();
    records = records.filter(r => r.cedula !== cedula);
    this.saveAll(records);
  }
};

// ==============================================================================
// 2. METADATOS Y CATÁLOGO DE PREGUNTAS (38 PREGUNTAS)
// ==============================================================================
const EXAM_QUESTIONS_MAP = {
  // Sección 1
  q1_1: { section: 'Sección 1: Liquidación de Nómina', title: '1.1 Calcule el valor de la hora ordinaria' },
  q1_2: { section: 'Sección 1: Liquidación de Nómina', title: '1.2 Calcule el valor total de horas extras diurnas' },
  q1_3: { section: 'Sección 1: Liquidación de Nómina', title: '1.3 Calcule el valor total de horas extras nocturnas' },
  q1_4: { section: 'Sección 1: Liquidación de Nómina', title: '1.4 Determine el total devengado' },
  q1_5: { section: 'Sección 1: Liquidación de Nómina', title: '1.5 Determine el Ingreso Base de Cotización (IBC)' },
  q1_6: { section: 'Sección 1: Liquidación de Nómina', title: '1.6 Calcule los descuentos del trabajador por salud y pensión' },
  q1_7: { section: 'Sección 1: Liquidación de Nómina', title: '1.7 Determine el neto a pagar' },

  // Sección 2
  q2_1: { section: 'Sección 2: Aportes a seguridad social (Planilla PILA)', title: '2.1 Determine el IBC para seguridad social' },
  q2_2: { section: 'Sección 2: Aportes a seguridad social (Planilla PILA)', title: '2.2 Calcule los aportes del empleador y del trabajador para Salud' },
  q2_3: { section: 'Sección 2: Aportes a seguridad social (Planilla PILA)', title: '2.3 Calcule los aportes del empleador y del trabajador para Pensión' },
  q2_4: { section: 'Sección 2: Aportes a seguridad social (Planilla PILA)', title: '2.4 Calcule los aportes para ARL (suponga riesgo clase I – 0.522%)' },
  q2_5: { section: 'Sección 2: Aportes a seguridad social (Planilla PILA)', title: '2.5 Calcule los aportes para Caja de compensación, SENA e ICBF' },
  q2_6: { section: 'Sección 2: Aportes a seguridad social (Planilla PILA)', title: '2.6 Determine el valor total a pagar en la planilla PILA' },

  // Sección 3
  q3_1: { section: 'Sección 3: Salario Integral y Topes (Parte A)', title: '3.1 Determine cuál es el factor prestacional del salario integral' },
  q3_2: { section: 'Sección 3: Salario Integral y Topes (Parte A)', title: '3.2 Determine el Ingreso Base de Cotización (IBC)' },
  q3_3: { section: 'Sección 3: Salario Integral y Topes (Parte A)', title: '3.3 Calcule los aportes del trabajador a salud y pensión' },
  q3_4: { section: 'Sección 3: Salario Integral y Topes (Parte A)', title: '3.4 Determine si tiene derecho a Prima, Cesantías y Recargos nocturnos' },
  q3_5: { section: 'Sección 3: Salario Integral y Topes (Parte B)', title: '3.5 Indique cuál es el tope máximo de cotización a seguridad social en Colombia' },
  q3_6: { section: 'Sección 3: Salario Integral y Topes (Parte B)', title: '3.6 Determine cuál debe ser el IBC real para aportes considerando el tope legal' },
  q3_7: { section: 'Sección 3: Salario Integral y Topes (Parte B)', title: '3.7 Calcule los aportes del trabajador a salud y pensión considerando el tope' },

  // Sección 4
  q4_1: { section: 'Sección 4: Pagos salariales y no salariales', title: '4.1 Identifique cuáles pagos constituyen salario' },
  q4_2: { section: 'Sección 4: Pagos salariales y no salariales', title: '4.2 Identifique cuáles pagos no constituyen salario' },
  q4_3: { section: 'Sección 4: Pagos salariales y no salariales', title: '4.3 Determine el IBC para seguridad social' },
  q4_4: { section: 'Sección 4: Pagos salariales y no salariales', title: '4.4 Explique qué condiciones deben cumplirse para que un pago no constituya salario' },

  // Sección 5
  q5_1: { section: 'Sección 5: Retención en la fuente', title: '5.1 Explique qué es la retención en la fuente por salarios' },
  q5_2: { section: 'Sección 5: Retención en la fuente', title: '5.2 Indique qué conceptos se pueden restar de la base de retención' },
  q5_3: { section: 'Sección 5: Retención en la fuente', title: '5.3 Mencione dos beneficios tributarios que pueden disminuir la retención' },
  q5_4: { section: 'Sección 5: Retención en la fuente', title: '5.4 Indique cuál es el límite máximo de deducciones permitidas' },

  // Sección 6
  q6_1: { section: 'Sección 6: Cumplimiento UGPP', title: '6.1 ¿Qué posible riesgo podría identificar la UGPP en esta estructura?' },
  q6_2: { section: 'Sección 6: Cumplimiento UGPP', title: '6.2 ¿Qué criterio utiliza la UGPP para determinar si un pago es realmente no salarial?' },
  q6_3: { section: 'Sección 6: Cumplimiento UGPP', title: '6.3 ¿Qué consecuencias podría tener una fiscalización de la UGPP?' },
  q6_4: { section: 'Sección 6: Cumplimiento UGPP', title: '6.4 ¿Qué recomendaciones haría para evitar sanciones?' },

  // Sección 7
  q7_1: { section: 'Sección 7: Legislación laboral', title: '7.1 ¿Qué es el Ingreso Base de Cotización (IBC)?' },
  q7_2: { section: 'Sección 7: Legislación laboral', title: '7.2 ¿Cuál es el porcentaje de aporte del trabajador a salud y pensión?' },
  q7_3: { section: 'Sección 7: Legislación laboral', title: '7.3 ¿Cuál es el porcentaje del recargo nocturno?' },
  q7_4: { section: 'Sección 7: Legislación laboral', title: '7.4 ¿Cuál es el porcentaje del recargo dominical o festivo?' },
  q7_5: { section: 'Sección 7: Legislación laboral', title: '7.5 ¿Quién paga las incapacidades del día 3 al 180?' },
  q7_6: { section: 'Sección 7: Legislación laboral', title: '7.6 ¿Quién tiene derecho al auxilio de transporte?' }
};

const TOTAL_QUESTIONS_COUNT = Object.keys(EXAM_QUESTIONS_MAP).length; // 38 preguntas

// NOTA DE CIBERSEGURIDAD:
// El Solucionario Oficial confidencial y el motor de evaluación residen 100% protegidos
// en el servidor Vercel (/api/grade). Ninguna respuesta ni criterio viaja al código del cliente.

// ==============================================================================
// 3. ESTADO DE LA APLICACIÓN
// ==============================================================================
const AppState = {
  currentCandidate: null,
  candidateMeta: null,
  isExamActive: false,
  isBlocked: false,
  attachedExcelFile: null,
  excelDirty: false,
  isUploadingRecording: false,
  autosaveTimer: null,
  adminData: [],
  adminFilter: 'ALL',
  adminSearchQuery: '',
  currentGradingCedula: null,
  showAnswerKeyInModal: true,
  adminAnswerKey: null // Entregado dinámicamente solo a Paola tras autenticación segura
};

// ==============================================================================
// 4. ELEMENTOS DEL DOM
// ==============================================================================
const DOM = {
  // Vistas
  viewIdentification: document.getElementById('viewIdentification'),
  viewExam: document.getElementById('viewExam'),
  viewBlocked: document.getElementById('viewBlocked'),
  viewFinished: document.getElementById('viewFinished'),
  viewAdmin: document.getElementById('viewAdmin'),

  // Formularios
  candidateLoginForm: document.getElementById('candidateLoginForm'),
  candidateNombres: document.getElementById('candidateNombres'),
  candidateApellidos: document.getElementById('candidateApellidos'),
  candidateCedula: document.getElementById('candidateCedula'),
  candidateEmail: document.getElementById('candidateEmail'),
  candidateBirthDate: document.getElementById('candidateBirthDate'),
  acceptSupervisionCheck: document.getElementById('acceptSupervisionCheck'),
  acceptDataProtectionCheck: document.getElementById('acceptDataProtectionCheck'),
  technicalExamForm: document.getElementById('technicalExamForm'),
  btnSubmitExam: document.getElementById('btnSubmitExam'),

  // Elementos de Anexo Excel
  inputExcelFile: document.getElementById('inputExcelFile'),
  excelDropZone: document.getElementById('excelDropZone'),
  dropzonePrompt: document.getElementById('dropzonePrompt'),
  btnBrowseExcel: document.getElementById('btnBrowseExcel'),
  filePreviewCard: document.getElementById('filePreviewCard'),
  previewFileName: document.getElementById('previewFileName'),
  previewFileSize: document.getElementById('previewFileSize'),
  btnRemoveExcelFile: document.getElementById('btnRemoveExcelFile'),
  modalExcelCard: document.getElementById('modalExcelCard'),
  modalExcelMeta: document.getElementById('modalExcelMeta'),
  btnDownloadCandidateExcel: document.getElementById('btnDownloadCandidateExcel'),

  // Elementos de Cabecera y Examen
  headerCandidateName: document.getElementById('headerCandidateName'),
  headerCandidateCedula: document.getElementById('headerCandidateCedula'),
  answeredQuestionsCount: document.getElementById('answeredQuestionsCount'),
  examProgressBar: document.getElementById('examProgressBar'),
  autosaveIndicator: document.getElementById('autosaveIndicator'),
  floatingCameraBubble: document.getElementById('floatingCameraBubble'),
  webcamLivePreview: document.getElementById('webcamLivePreview'),

  // Elementos de Bloqueo
  blockedCandidateName: document.getElementById('blockedCandidateName'),
  blockedCandidateCedula: document.getElementById('blockedCandidateCedula'),
  blockedTimestamp: document.getElementById('blockedTimestamp'),
  blockedReasonText: document.getElementById('blockedReasonText'),

  // Elementos de Finalizado
  finishedCandidateName: document.getElementById('finishedCandidateName'),
  finishedCandidateCedula: document.getElementById('finishedCandidateCedula'),
  finishedDate: document.getElementById('finishedDate'),

  // Panel Admin
  statTotalCandidates: document.getElementById('statTotalCandidates'),
  statFinalizedCandidates: document.getElementById('statFinalizedCandidates'),
  statInProgressCandidates: document.getElementById('statInProgressCandidates'),
  statBlockedCandidates: document.getElementById('statBlockedCandidates'),
  adminSearchInput: document.getElementById('adminSearchInput'),
  adminTableBody: document.getElementById('adminTableBody'),
  btnRefreshAdminTable: document.getElementById('btnRefreshAdminTable'),
  filterPills: document.querySelectorAll('.filter-pill'),

  // Modales
  responsesModal: document.getElementById('responsesModal'),
  modalCandidateNameTitle: document.getElementById('modalCandidateNameTitle'),
  modalCandidateMetaInfo: document.getElementById('modalCandidateMetaInfo'),
  modalResponsesContent: document.getElementById('modalResponsesContent'),
  modalRecordingCard: document.getElementById('modalRecordingCard'),
  modalRecordingPlayer: document.getElementById('modalRecordingPlayer'),
  recordingPlayerWrapper: document.getElementById('recordingPlayerWrapper'),
  modalRecordingMeta: document.getElementById('modalRecordingMeta'),
  btnToggleRecordingCollapse: document.getElementById('btnToggleRecordingCollapse'),
  btnDeleteCandidateRecording: document.getElementById('btnDeleteCandidateRecording'),
  btnCloseResponsesModal: document.getElementById('btnCloseResponsesModal'),
  btnDoneViewingResponses: document.getElementById('btnDoneViewingResponses'),
  btnExportResponses: document.getElementById('btnExportResponses'),
  liveGradingScore: document.getElementById('liveGradingScore'),
  btnAutoGradeCandidate: document.getElementById('btnAutoGradeCandidate'),
  btnToggleAnswerKey: document.getElementById('btnToggleAnswerKey'),
  labelToggleAnswerKey: document.getElementById('labelToggleAnswerKey'),
  btnSaveGrading: document.getElementById('btnSaveGrading'),

  confirmResetModal: document.getElementById('confirmResetModal'),
  confirmModalTitle: document.getElementById('confirmModalTitle'),
  confirmModalSubtitle: document.getElementById('confirmModalSubtitle'),
  confirmModalIconBox: document.getElementById('confirmModalIconBox'),
  resetTargetName: document.getElementById('resetTargetName'),
  resetTargetCedula: document.getElementById('resetTargetCedula'),
  btnCancelReset: document.getElementById('btnCancelReset'),
  btnConfirmReset: document.getElementById('btnConfirmReset'),

  // Login de Administrador (Paola)
  btnOpenAdminLogin: document.getElementById('btnOpenAdminLogin'),
  adminLoginModal: document.getElementById('adminLoginModal'),
  btnCloseAdminLogin: document.getElementById('btnCloseAdminLogin'),
  btnCancelAdminLogin: document.getElementById('btnCancelAdminLogin'),
  adminLoginForm: document.getElementById('adminLoginForm'),
  adminUsernameInput: document.getElementById('adminUsernameInput'),
  adminPasswordInput: document.getElementById('adminPasswordInput'),
  adminLoginError: document.getElementById('adminLoginError'),
  btnAdminLogout: document.getElementById('btnAdminLogout'),

  // Toast
  toastNotification: document.getElementById('toastNotification'),
  toastTitle: document.getElementById('toastTitle'),
  toastMessage: document.getElementById('toastMessage')
};

// ==============================================================================
// 5. UTILIDADES DE INTERFAZ (TOAST, FORMATEO)
// ==============================================================================
function showToast(title, message, type = 'info') {
  if (!DOM.toastNotification) return;
  DOM.toastTitle.textContent = title;
  DOM.toastMessage.textContent = message;
  DOM.toastNotification.className = `toast-notification ${type}`;
  DOM.toastNotification.classList.remove('hidden');

  setTimeout(() => {
    DOM.toastNotification.classList.add('hidden');
  }, 4500);
}

function formatDate(isoString) {
  if (!isoString) return '---';
  try {
    const d = new Date(isoString);
    return d.toLocaleString('es-CO', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  } catch {
    return isoString;
  }
}

function sanitizeCedula(str) {
  return (str || '').toString().replace(/\D/g, '').trim();
}

// ==============================================================================
// 6. CAPA DE DATOS Y SERVICIOS BLINDADOS (BACKEND VERCEL + SUPABASE PROTEGIDO)
// ==============================================================================
const DatabaseService = {
  // 1. Acciones seguras del candidato mediadas por /api/candidate
  async candidateAction(action, payload) {
    try {
      const res = await fetch('/api/candidate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...payload })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        return data;
      }
      if (res.status === 404 || ((res.status === 405 || res.status === 501) && !data.error)) {
        return null; // Endpoint no desplegado o servidor local estático (Live Server / serve)
      }
      return {
        _error: true,
        status: res.status,
        error: data.error || `Error del servidor (${res.status})`,
        field: data.field
      };
    } catch (err) {
      console.warn(`[ApiService] /api/candidate (${action}) fallback local:`, err);
      return null;
    }
  },

  // 2. Consulta de candidatos para Paola (Solo con token administrativo HMAC)
  async getAllCandidates() {
    const token = sessionStorage.getItem('LP_ADMIN_TOKEN');
    if (token) {
      try {
        const res = await fetch('/api/admin-data', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
          const json = await res.json();
          return json.candidates || [];
        }
        if (res.status === 401) {
          sessionStorage.removeItem('LP_ADMIN_AUTH');
          sessionStorage.removeItem('LP_ADMIN_TOKEN');
          closeAdminPanel();
          showToast('Sesión Expirada', 'Su sesión de Recursos Humanos ha expirado. Ingrese nuevamente.', 'warning');
          return [];
        }
      } catch (err) {
        console.warn('Fallo /api/admin-data, intentando fallback:', err);
      }
    }

    if (supabaseClient) {
      try {
        const { data, error } = await supabaseClient
          .from('pruebas_nomina')
          .select('*')
          .order('fecha', { ascending: false });
        if (!error && data) return data;
      } catch (e) {
        console.warn(e);
      }
    }
    return LocalStorageDB.getAll();
  },

  // 3. Eliminar candidato (Solo con token administrativo HMAC)
  async deleteCandidate(cedula) {
    const token = sessionStorage.getItem('LP_ADMIN_TOKEN');
    if (token) {
      try {
        const res = await fetch(`/api/admin-data?cedula=${encodeURIComponent(cedula)}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
          LocalStorageDB.deleteByCedula(cedula);
          return true;
        }
      } catch (err) {
        console.warn('Fallo /api/admin-data delete:', err);
      }
    }

    if (supabaseClient) {
      try {
        await supabaseClient.from('pruebas_nomina').delete().eq('cedula', cedula);
      } catch (e) {
        console.warn(e);
      }
    }
    LocalStorageDB.deleteByCedula(cedula);
    return true;
  },

  // 3.1 Eliminar únicamente la grabación de pantalla para liberar almacenamiento (Ley 1581 de 2012)
  async deleteCandidateRecording(cedula) {
    const token = sessionStorage.getItem('LP_ADMIN_TOKEN');
    if (token) {
      try {
        const res = await fetch(`/api/admin-data?cedula=${encodeURIComponent(cedula)}&action=delete-recording`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) return true;
      } catch (err) {
        console.warn('Fallo /api/admin-data delete-recording:', err);
      }
    }

    if (supabaseClient) {
      try {
        await supabaseClient.from('pruebas_nomina').update({
          grabacion_url: null,
          grabacion_size: null
        }).eq('cedula', cedula);
        return true;
      } catch (e) {
        console.warn('Fallo Supabase directo delete recording:', e);
      }
    }
    return false;
  },

  // 4. Servicio Confidencial de Calificación y Solucionario (/api/grade)
  async getOrSaveGrade(cedula, answers, customGrades = null, save = false) {
    const token = sessionStorage.getItem('LP_ADMIN_TOKEN');
    if (!token) throw new Error('Token administrativo no encontrado');

    const res = await fetch('/api/grade', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ cedula, answers, customGrades, save })
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || `Error ${res.status}`);
    }
    return await res.json();
  },

  // Fallbacks de compatibilidad
  async getByCedula(cedula) {
    if (supabaseClient) {
      try {
        const { data, error } = await supabaseClient
          .from('pruebas_nomina')
          .select('*')
          .eq('cedula', cedula)
          .maybeSingle();
        if (!error && data) return data;
      } catch (err) {
        console.warn(err);
      }
    }
    return LocalStorageDB.findByCedula(cedula);
  },

  async insertCandidate(candidate) {
    if (supabaseClient) {
      try {
        const { error } = await supabaseClient
          .from('pruebas_nomina')
          .insert([candidate]);
        if (!error) return { ...candidate, fecha: candidate.fecha || new Date().toISOString() };
      } catch (err) {
        console.warn(err);
      }
    }
    return LocalStorageDB.insert(candidate);
  },

  async updateCandidate(cedula, updates) {
    if (supabaseClient) {
      try {
        const { error } = await supabaseClient
          .from('pruebas_nomina')
          .update(updates)
          .eq('cedula', cedula);
        if (!error) return { cedula, ...updates };
      } catch (err) {
        console.warn(err);
      }
    }
    return LocalStorageDB.updateByCedula(cedula, updates);
  }
};

// ==============================================================================
// 6.5 CRONÓMETRO DE EVALUACIÓN: 1 HORA Y MEDIA (90 MINUTOS = 5400 SEGUNDOS)
// ==============================================================================
const ExamTimer = {
  TOTAL_DURATION_SECONDS: 90 * 60, // 5400 segundos = 1 hora y 30 minutos
  intervalId: null,
  startTime: null,

  init(candidateCedula, existingStartTime = null) {
    this.stop();

    const storageKey = `LP_EXAM_START_${candidateCedula}`;
    let start = existingStartTime;

    if (!start) {
      const stored = sessionStorage.getItem(storageKey);
      if (stored) {
        start = parseInt(stored, 10);
      }
    }

    if (!start || isNaN(start)) {
      start = Date.now();
      sessionStorage.setItem(storageKey, start.toString());
    }

    this.startTime = start;
    this.updateDisplay();

    this.intervalId = setInterval(() => {
      this.tick();
    }, 1000);
  },

  getRemainingSeconds() {
    if (!this.startTime) return this.TOTAL_DURATION_SECONDS;
    const elapsedSeconds = Math.floor((Date.now() - this.startTime) / 1000);
    return Math.max(0, this.TOTAL_DURATION_SECONDS - elapsedSeconds);
  },

  tick() {
    if (!AppState.isExamActive || AppState.isBlocked) {
      this.stop();
      return;
    }

    const remaining = this.getRemainingSeconds();
    this.updateDisplay(remaining);

    // Advertencias en pantalla
    if (remaining === 900) { // 15 minutos
      showToast('Tiempo Restante', 'Atención: Dispone de los últimos 15 minutos para finalizar su prueba técnica.', 'warning');
    } else if (remaining === 300) { // 5 minutos
      showToast('Tiempo Crítico', 'Últimos 5 minutos de examen. Asegúrese de completar sus respuestas.', 'error');
    }

    // Al llegar a 0 segundos, auto-envío del examen
    if (remaining <= 0) {
      this.stop();
      this.handleExpired();
    }
  },

  updateDisplay(remaining = null) {
    if (remaining === null) remaining = this.getRemainingSeconds();

    const hours = Math.floor(remaining / 3600);
    const minutes = Math.floor((remaining % 3600) / 60);
    const seconds = remaining % 60;

    const formatted = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

    const displayEl = document.getElementById('examCountdown');
    const pillEl = document.getElementById('examTimerPill');

    if (displayEl) {
      displayEl.textContent = formatted;
    }

    if (pillEl) {
      if (remaining <= 300) {
        pillEl.className = 'timer-pill timer-critical';
      } else if (remaining <= 900) {
        pillEl.className = 'timer-pill timer-warning';
      } else {
        pillEl.className = 'timer-pill';
      }
    }
  },

  async handleExpired() {
    console.warn('⏱️ Límite de tiempo alcanzado (1h 30m). Enviando evaluación automáticamente.');
    showToast('Tiempo Cumplido', 'Ha finalizado la hora y media de evaluación. Guardando y enviando sus respuestas...', 'warning');
    await handleSubmitExam(true);
  },

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }
};

// ==============================================================================
// 6.5 CONTROL DE PANTALLA COMPLETA OBLIGATORIA (SIN OPCIÓN DE MINIMIZAR)
// ==============================================================================
async function requestFullScreenMode() {
  try {
    const el = document.documentElement;
    if (el.requestFullscreen) {
      await el.requestFullscreen();
    } else if (el.webkitRequestFullscreen) {
      await el.webkitRequestFullscreen();
    } else if (el.mozRequestFullScreen) {
      await el.mozRequestFullScreen();
    } else if (el.msRequestFullscreen) {
      await el.msRequestFullscreen();
    }
  } catch (err) {
    console.warn('Pantalla completa no activada automáticamente:', err);
  }
}

function exitFullScreenMode() {
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement) {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen().catch(() => {});
      } else if (document.mozCancelFullScreen) {
        document.mozCancelFullScreen().catch(() => {});
      } else if (document.msExitFullscreen) {
        document.msExitFullscreen().catch(() => {});
      }
    }
  } catch (err) {}
}

// ==============================================================================
// 7. SISTEMA ANTIFRAUDE ESTRICTO (ACTIVO ÚNICAMENTE EN EXAMEN)
// ==============================================================================
// Valida si el texto del portapapeles corresponde exclusivamente a una cifra numérica corta de Excel
// (ej. "$4.441.667", "177666,67", "41,18%", "-355.333") y rechaza cualquier letra, palabra o párrafo.
function isNumericExcelPaste(rawText) {
  if (typeof rawText !== 'string') return false;
  const trimmed = rawText.trim();
  if (!trimmed || trimmed.length > 32) return false;
  if (!/\d/.test(trimmed)) return false;
  if (/[a-zA-ZáéíóúÁÉÍÓÚàèìòùÀÈÌÒÙâêîôûÂÊÎÔÛñÑüÜçÇ]/.test(trimmed)) return false;
  // Rechazar saltos de línea internos (múltiples filas/celdas o bloques)
  if (/[\r\n]/.test(trimmed)) return false;
  return /^[\d\s\$\.,%\+\-\/\*\=\(\):]+$/.test(trimmed);
}

const AntiFraudSystem = {
  isPaused: false,
  eventHandlers: {},

  pause() {
    this.isPaused = true;
  },

  resume() {
    this.isPaused = false;
  },

  init() {
    this.eventHandlers = {
      // 1. Cambio de pestaña / visibilidad (Autorizado para usar Microsoft Excel)
      visibilityChange: () => {
        // En modo Excel autorizado no se bloquea por alternar ventana o minimizar.
        // La supervisión se realiza mediante grabación obligatoria e ininterrumpida de pantalla completa (Ley 1581).
      },

      // 2. Pérdida de foco de ventana (Autorizado para operar en Microsoft Excel)
      windowBlur: () => {
        // En modo Excel autorizado no se bloquea por pérdida de foco.
        // Todo lo que ocurra en el monitor continúa registrándose en video continuo de auditoría.
      },

      // 3. Intento de recargar o abandonar la página
      beforeUnload: (e) => {
        if (!AppState.isExamActive || AppState.isBlocked || this.isPaused) return;
        const msg = 'La prueba técnica está en curso. Si recarga o abandona esta página, su examen será anulado definitivamente.';
        e.preventDefault();
        e.returnValue = msg;
        return msg;
      },

      // 4. Salida o navegación externa
      pageHide: () => {
        if (!AppState.isExamActive || AppState.isBlocked || this.isPaused) return;
        this.triggerBlock('Abandono de la página detectado (pagehide/navegación externa).');
      },

      // 5. Intento de navegación con botones atrás/adelante del navegador
      popState: () => {
        if (!AppState.isExamActive || AppState.isBlocked || this.isPaused) return;
        try {
          history.pushState({ inExam: true }, '', window.location.href);
        } catch (e) {}
        this.triggerBlock('Intento de navegación hacia atrás o cambio de página en el navegador.');
      },

      // 6. Bloqueo total de copiar dentro de la plataforma (Ctrl+C / menú copiar)
      copy: (e) => {
        if (!AppState.isExamActive || AppState.isBlocked || this.isPaused) return;
        e.preventDefault();
        showToast(
          'Copia Bloqueada',
          'Copiar contenido dentro de la plataforma está deshabilitado durante la evaluación.',
          'warning'
        );
      },

      // 7. Bloqueo total de cortar dentro de la plataforma (Ctrl+X / menú cortar)
      cut: (e) => {
        if (!AppState.isExamActive || AppState.isBlocked || this.isPaused) return;
        e.preventDefault();
        showToast(
          'Acción Bloqueada',
          'Cortar contenido dentro de la plataforma está deshabilitado durante la evaluación.',
          'warning'
        );
      },

      // 8. Pegado estrictamente filtrado: SOLO acepta cifras numéricas cortas de Excel; bloquea cualquier texto o párrafo
      paste: (e) => {
        if (!AppState.isExamActive || AppState.isBlocked || this.isPaused) return;
        e.preventDefault();

        const target = e.target;
        const targetTag = (target && target.tagName) ? target.tagName.toUpperCase() : '';
        if (targetTag !== 'INPUT' && targetTag !== 'TEXTAREA') {
          showToast('Acción Restringida', 'El pegado está deshabilitado fuera de los campos de respuesta.', 'warning');
          return;
        }

        const clipboardText = (e.clipboardData || window.clipboardData)
          ? (e.clipboardData || window.clipboardData).getData('text')
          : '';

        if (!isNumericExcelPaste(clipboardText)) {
          showToast(
            'Pegado de Texto Bloqueado',
            'Solo se permite pegar cifras numéricas calculadas en Excel (ej. $4.441.667). Las respuestas de texto deben digitarse manualmente.',
            'error'
          );
          return;
        }

        const cleanNumber = clipboardText.trim();
        try {
          const start = typeof target.selectionStart === 'number' ? target.selectionStart : target.value.length;
          const end = typeof target.selectionEnd === 'number' ? target.selectionEnd : target.value.length;
          if (typeof target.setRangeText === 'function') {
            target.setRangeText(cleanNumber, start, end, 'end');
          } else {
            target.value = target.value.slice(0, start) + cleanNumber + target.value.slice(end);
          }
          target.dispatchEvent(new Event('input', { bubbles: true }));
        } catch (insertErr) {
          console.warn('Error insertando cifra validada:', insertErr);
        }
      },

      // 8.1 Bloqueo de arrastrar y soltar texto externo hacia los campos de respuesta
      drop: (e) => {
        if (!AppState.isExamActive || AppState.isBlocked || this.isPaused) return;
        if (e.target && typeof e.target.closest === 'function' && e.target.closest('#excelDropZone')) {
          return; // Permitir soltar archivo .xlsx únicamente en la zona de anexo final
        }
        e.preventDefault();
        showToast(
          'Arrastre de Texto Bloqueado',
          'No se permite arrastrar texto externo hacia los campos de respuesta.',
          'warning'
        );
      },

      // 9. Clic derecho / menú contextual neutralizado (sin anulación accidental por touchpad)
      contextMenu: (e) => {
        if (!AppState.isExamActive || AppState.isBlocked || this.isPaused) return;
        e.preventDefault();
        showToast(
          'Acción Restringida',
          'El menú contextual está inhabilitado durante la evaluación técnica.',
          'warning'
        );
      },

      // 10. Intento de seleccionar texto fuera de inputs y textareas
      selectStart: (e) => {
        if (!AppState.isExamActive || AppState.isBlocked || this.isPaused) return;
        const targetTag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
        if (targetTag !== 'INPUT' && targetTag !== 'TEXTAREA') {
          e.preventDefault();
        }
      },

      // 11. Atajos de teclado bloqueados (F12, DevTools, Ctrl+U, etc.)
      keyDown: (e) => {
        if (!AppState.isExamActive || AppState.isBlocked || this.isPaused) return;

        const isCtrlOrCmd = e.ctrlKey || e.metaKey;
        const key = e.key.toUpperCase();

        // F12 (Herramientas de desarrollo)
        if (e.key === 'F12') {
          e.preventDefault();
          this.triggerBlock('Intento de abrir herramientas de desarrollo (tecla F12).');
          return;
        }

        // Ctrl+Shift+I / Ctrl+Shift+J / Ctrl+Shift+C (Consola / Inspeccionar)
        if (isCtrlOrCmd && e.shiftKey && (key === 'I' || key === 'J' || key === 'C')) {
          e.preventDefault();
          this.triggerBlock('Intento de inspeccionar elementos o abrir consola del navegador.');
          return;
        }

        // Ctrl+U (Ver código fuente)
        if (isCtrlOrCmd && key === 'U') {
          e.preventDefault();
          this.triggerBlock('Intento de ver el código fuente de la página (Ctrl+U).');
          return;
        }

        // Ctrl+C / Ctrl+X (Copiar o Cortar bloqueado en toda la plataforma)
        if (isCtrlOrCmd && (key === 'C' || key === 'X')) {
          e.preventDefault();
          showToast(
            'Copia Bloqueada',
            'Copiar o cortar contenido dentro de la plataforma está deshabilitado durante la evaluación.',
            'warning'
          );
          return;
        }

        // Ctrl+V (Pegar: fuera de campos se bloquea; dentro de campos lo filtra el evento paste aceptando solo cifras)
        if (isCtrlOrCmd && key === 'V') {
          const targetTag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
          if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') {
            return; // El manejador 'paste' validará que sea exclusivamente una cifra numérica de Excel
          }
          e.preventDefault();
          showToast('Acción Restringida', 'El pegado está deshabilitado.', 'warning');
          return;
        }

        // Ctrl+P (Imprimir neutralizado sin bloqueo por memoria muscular)
        if (isCtrlOrCmd && key === 'P') {
          e.preventDefault();
          showToast('Acción Restringida', 'La impresión de la prueba técnica está deshabilitada.', 'warning');
          return;
        }

        // Ctrl+S (Guardar página neutralizado: evita falsos positivos al alternar con Excel)
        if (isCtrlOrCmd && key === 'S') {
          e.preventDefault();
          showToast('Autoguardado Activo', 'Sus respuestas en la plataforma se guardan automáticamente en tiempo real.', 'info');
          return;
        }

        // Alt + Tab está autorizado para alternar con Microsoft Excel.
        // No llamamos preventDefault ni triggerBlock para que Windows conmute de ventana naturalmente.
      },

      // 12. Salida de pantalla completa o minimización (Autorizada para ver Excel y barra de tareas)
      fullscreenChange: () => {
        // En modo Excel autorizado, salir de pantalla completa no anula la prueba.
        // La supervisión estricta se garantiza mediante la grabación obligatoria e ininterrumpida de pantalla completa en video.
      }
    };
  },

  activate() {
    this.init();
    this.isPaused = false;
    this.activatedAt = Date.now();
    document.addEventListener('visibilitychange', this.eventHandlers.visibilityChange);
    window.addEventListener('blur', this.eventHandlers.windowBlur);
    window.addEventListener('beforeunload', this.eventHandlers.beforeUnload);
    window.addEventListener('pagehide', this.eventHandlers.pageHide);
    window.addEventListener('popstate', this.eventHandlers.popState);
    document.addEventListener('copy', this.eventHandlers.copy);
    document.addEventListener('cut', this.eventHandlers.cut);
    document.addEventListener('paste', this.eventHandlers.paste);
    document.addEventListener('drop', this.eventHandlers.drop);
    document.addEventListener('contextmenu', this.eventHandlers.contextMenu);
    document.addEventListener('selectstart', this.eventHandlers.selectStart);
    document.addEventListener('keydown', this.eventHandlers.keyDown);
    document.addEventListener('fullscreenchange', this.eventHandlers.fullscreenChange);
    document.addEventListener('webkitfullscreenchange', this.eventHandlers.fullscreenChange);
    document.addEventListener('mozfullscreenchange', this.eventHandlers.fullscreenChange);
    document.addEventListener('MSFullscreenChange', this.eventHandlers.fullscreenChange);
    console.log('🛡️ Sistema Antifraude Estricto ACTIVADO.');
  },

  deactivate() {
    if (!this.eventHandlers.visibilityChange) return;
    document.removeEventListener('visibilitychange', this.eventHandlers.visibilityChange);
    window.removeEventListener('blur', this.eventHandlers.windowBlur);
    window.removeEventListener('beforeunload', this.eventHandlers.beforeUnload);
    window.removeEventListener('pagehide', this.eventHandlers.pageHide);
    window.removeEventListener('popstate', this.eventHandlers.popState);
    document.removeEventListener('copy', this.eventHandlers.copy);
    document.removeEventListener('cut', this.eventHandlers.cut);
    document.removeEventListener('paste', this.eventHandlers.paste);
    document.removeEventListener('drop', this.eventHandlers.drop);
    document.removeEventListener('contextmenu', this.eventHandlers.contextMenu);
    document.removeEventListener('selectstart', this.eventHandlers.selectStart);
    document.removeEventListener('keydown', this.eventHandlers.keyDown);
    document.removeEventListener('fullscreenchange', this.eventHandlers.fullscreenChange);
    document.removeEventListener('webkitfullscreenchange', this.eventHandlers.fullscreenChange);
    document.removeEventListener('mozfullscreenchange', this.eventHandlers.fullscreenChange);
    document.removeEventListener('MSFullscreenChange', this.eventHandlers.fullscreenChange);
    console.log('🛡️ Sistema Antifraude DESACTIVADO.');
  },

  async triggerBlock(reason) {
    if (AppState.isBlocked) return;
    AppState.isBlocked = true;
    AppState.isExamActive = false;

    clearTimeout(AppState.autosaveTimer);
    this.deactivate();
    ExamTimer.stop();
    exitFullScreenMode();

    console.error('🚨 BLOQUEO ANTIFRAUDE DISPARADO:', reason);

    // 1. Recoger respuestas parciales que llevaba hasta este segundo
    const partialAnswers = collectCurrentAnswers({ includeExcelPayload: true });
    const candidateCedula = AppState.currentCandidate ? AppState.currentCandidate.cedula : 'DESCONOCIDA';
    const candidateNombre = AppState.currentCandidate ? AppState.currentCandidate.nombre : 'CANDIDATO';

    // 2. Almacenar estado de bloqueo en sessionStorage inmediatamente
    sessionStorage.setItem('LP_BLOCKED_CEDULA', candidateCedula);
    sessionStorage.setItem('LP_BLOCKED_REASON', reason);
    sessionStorage.setItem('LP_BLOCKED_NAME', candidateNombre);
    sessionStorage.setItem('LP_BLOCKED_TIMESTAMP', new Date().toISOString());

    // 3. Mostrar pantalla roja inmediata de anulación
    renderBlockedView({
      nombre: candidateNombre,
      cedula: candidateCedula,
      motivo_bloqueo: reason,
      fecha: new Date().toISOString()
    });

    // 4. Guardar estado de bloqueo mediante API segura del servidor
    try {
      const serverBlock = await DatabaseService.candidateAction('block', {
        cedula: candidateCedula,
        reason: reason,
        answers: partialAnswers
      });
      if (!serverBlock) {
        await DatabaseService.updateCandidate(candidateCedula, {
          estado: 'BLOQUEADO',
          motivo_bloqueo: reason,
          respuestas: partialAnswers
        });
      }
      AppState.excelDirty = false;
    } catch (err) {
      console.error('Error al actualizar bloqueo:', err);
    }

    // 5. Detener y subir la grabación de pantalla acumulada protegiendo contra cierre prematuro
    await syncRecordingWithUnloadGuard(candidateCedula, 'blocked');
  }
};

async function syncRecordingWithUnloadGuard(candidateCedula, viewMode = 'finished') {
  if (typeof ScreenAudioRecorder === 'undefined' || !ScreenAudioRecorder.isRecording || !candidateCedula) {
    return;
  }

  const syncBox = viewMode === 'blocked'
    ? document.getElementById('blockedRecordingSyncBox')
    : document.getElementById('finishedRecordingSyncRow');
  const syncText = viewMode === 'blocked'
    ? document.getElementById('blockedRecordingSyncText')
    : document.getElementById('finishedRecordingSyncText');

  if (syncBox) syncBox.classList.remove('hidden');
  if (syncText) {
    syncText.textContent = '⏳ Subiendo grabación de auditoría (por favor no cierre esta pestaña)...';
  }

  AppState.isUploadingRecording = true;
  const unloadGuard = (e) => {
    if (!AppState.isUploadingRecording) return;
    const msg = 'La grabación de auditoría aún se está guardando. Espere unos segundos antes de cerrar.';
    e.preventDefault();
    e.returnValue = msg;
    return msg;
  };
  window.addEventListener('beforeunload', unloadGuard);

  try {
    const res = await ScreenAudioRecorder.stopAndUpload(candidateCedula);
    if (syncText) {
      syncText.textContent = res
        ? '✅ Grabación sincronizada correctamente. Ya puede cerrar esta ventana.'
        : '✅ Registro completado.';
    }
  } catch (e) {
    console.warn('Advertencia al subir grabación:', e);
    if (syncText) syncText.textContent = '✅ Registro finalizado.';
  } finally {
    AppState.isUploadingRecording = false;
    window.removeEventListener('beforeunload', unloadGuard);
  }
}

// ==============================================================================
// 7.1 MÓDULO DE GRABACIÓN DE PANTALLA Y AUDIO OPTIMIZADO (LEY 1581 DE 2012)
// Diseñado especialmente para plan gratuito de Supabase (Límite 50MB / 1GB total):
// - 1 a 2 FPS (Frames por segundo)
// - Audio mono comprimido (Opus 16 kbps)
// - Peso estimado en 90 minutos: ~15 a 25 MB
// ==============================================================================
const ScreenAudioRecorder = {
  mediaRecorder: null,
  recordedChunks: [],
  screenStream: null,
  cameraStream: null,
  combinedStream: null,
  isRecording: false,

  async requestPermissionsAndStart() {
    this.recordedChunks = [];

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      const unsupportedErr = new Error('Este navegador o dispositivo no soporta captura de pantalla completa.');
      unsupportedErr.code = 'UNSUPPORTED_DEVICE';
      throw unsupportedErr;
    }

    // 1. Captura de pantalla completa a 1-2 FPS
    this.screenStream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        displaySurface: 'monitor',
        frameRate: { ideal: 1, max: 2 },
        width: { ideal: 1280, max: 1920 },
        height: { ideal: 720, max: 1080 }
      },
      audio: false
    });

    // Supervisión antifraude: Exigir que seleccione "Toda la pantalla" (monitor completo) y no solo una pestaña/ventana
    const videoTrack = this.screenStream.getVideoTracks()[0];
    if (videoTrack && typeof videoTrack.getSettings === 'function') {
      const settings = videoTrack.getSettings();
      if (settings && settings.displaySurface && settings.displaySurface !== 'monitor') {
        this.stopStreams();
        const surfaceErr = new Error('Debe compartir TODA LA PANTALLA (no solo una pestaña o ventana).');
        surfaceErr.code = 'NOT_FULL_MONITOR';
        throw surfaceErr;
      }
    }

    // Supervisión antifraude: Si el candidato detiene la compartición de pantalla
    if (videoTrack) {
      videoTrack.addEventListener('ended', () => {
        if (AppState.isExamActive && !AppState.isBlocked) {
          AntiFraudSystem.triggerBlock(
            'El candidato detuvo la compartición obligatoria de pantalla (violación del protocolo de supervisión Ley 1581).'
          );
        }
      });
    }

    // 2. Captura de CÁMARA WEB FACIAL y MICRÓFONO AMBIENTAL (Supervisión Biométrica Ley 1581)
    try {
      this.cameraStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 320, max: 640 },
          height: { ideal: 240, max: 480 },
          frameRate: { ideal: 10, max: 15 }
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 16000
        }
      });

      // Mostrar cámara en la burbuja flotante del candidato en tiempo real
      if (DOM.webcamLivePreview && this.cameraStream) {
        DOM.webcamLivePreview.srcObject = this.cameraStream;
        if (DOM.floatingCameraBubble) {
          DOM.floatingCameraBubble.classList.remove('hidden');
        }
        // Activar Picture-in-Picture nativo si el navegador lo permite para que la cámara
        // permanezca visible encima de Microsoft Excel en la grabación de pantalla completa
        DOM.webcamLivePreview.addEventListener('loadedmetadata', () => {
          if (document.pictureInPictureEnabled && !DOM.webcamLivePreview.disablePictureInPicture) {
            DOM.webcamLivePreview.requestPictureInPicture().catch(() => {});
          }
        }, { once: true });
      }
      const recLabel = document.querySelector('#recordingLiveIndicator .rec-label');
      if (recLabel) recLabel.textContent = 'REC • Pantalla, Cámara & Audio';
    } catch (camErr) {
      console.warn('Cámara web no disponible o denegada, intentando solo micrófono:', camErr);
      try {
        this.cameraStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            sampleRate: 16000
          },
          video: false
        });
        const recLabel = document.querySelector('#recordingLiveIndicator .rec-label');
        if (recLabel) recLabel.textContent = 'REC • Pantalla & Audio';
      } catch (audioErr) {
        console.warn('Micrófono tampoco disponible:', audioErr);
        this.cameraStream = null;
        const recLabel = document.querySelector('#recordingLiveIndicator .rec-label');
        if (recLabel) recLabel.textContent = 'REC • Pantalla Completa';
      }
    }

    // 3. Combinar pistas para el archivo final de video
    const tracks = [...this.screenStream.getVideoTracks()];
    if (this.cameraStream) {
      // Agregar audio a la grabación
      const audioTracks = this.cameraStream.getAudioTracks();
      if (audioTracks.length > 0) {
        tracks.push(audioTracks[0]);
      }
    }
    this.combinedStream = new MediaStream(tracks);

    // 4. Iniciar MediaRecorder ultra comprimido
    let mimeType = 'video/webm;codecs=vp8,opus';
    if (!MediaRecorder.isTypeSupported(mimeType)) {
      mimeType = 'video/webm';
    }

    const options = {
      mimeType,
      videoBitsPerSecond: 25000,
      audioBitsPerSecond: 16000
    };

    try {
      this.mediaRecorder = new MediaRecorder(this.combinedStream, options);
    } catch (e) {
      this.mediaRecorder = new MediaRecorder(this.combinedStream);
    }

    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.recordedChunks.push(e.data);
      }
    };

    this.mediaRecorder.start(10000);
    this.isRecording = true;
    console.log('🎥 Grabación técnica de pantalla, cámara facial y audio iniciada.');
    return true;
  },

  stopStreams() {
    if (document.pictureInPictureElement) {
      document.exitPictureInPicture().catch(() => {});
    }
    if (this.screenStream) {
      this.screenStream.getTracks().forEach(t => t.stop());
      this.screenStream = null;
    }
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach(t => t.stop());
      this.cameraStream = null;
    }
    if (this.combinedStream) {
      this.combinedStream.getTracks().forEach(t => t.stop());
      this.combinedStream = null;
    }
    if (DOM.floatingCameraBubble) {
      DOM.floatingCameraBubble.classList.add('hidden');
    }
    if (DOM.webcamLivePreview) {
      DOM.webcamLivePreview.srcObject = null;
    }
  },

  async stopAndUpload(cedula) {
    if (!this.isRecording || !this.mediaRecorder) {
      return null;
    }
    this.isRecording = false;

    return new Promise((resolve) => {
      this.mediaRecorder.onstop = async () => {
        try {
          this.stopStreams();
          if (this.recordedChunks.length === 0) {
            resolve(null);
            return;
          }

          const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
          const sizeMB = (blob.size / (1024 * 1024)).toFixed(2);
          console.log(`📦 Grabación finalizada. Peso: ${sizeMB} MB`);

          const fileName = `rec_${cedula}_${Date.now()}.webm`;
          let uploadedUrl = null;

          if (supabaseClient) {
            try {
              const { data, error } = await supabaseClient
                .storage
                .from('grabaciones-pruebas')
                .upload(fileName, blob, {
                  contentType: 'video/webm',
                  cacheControl: '3600',
                  upsert: false
                });

              if (!error && data) {
                const { data: urlData } = supabaseClient
                  .storage
                  .from('grabaciones-pruebas')
                  .getPublicUrl(fileName);
                uploadedUrl = urlData ? urlData.publicUrl : fileName;
              } else {
                console.warn('Error subiendo archivo a Supabase Storage:', error);
              }
            } catch (err) {
              console.warn('Fallo conexión storage:', err);
            }
          }

          if (uploadedUrl) {
            await DatabaseService.candidateAction('save-recording', {
              cedula,
              grabacion_url: uploadedUrl,
              grabacion_size: blob.size
            });
            resolve({ url: uploadedUrl, size: blob.size });
          } else {
            resolve(null);
          }
        } catch (e) {
          console.error('Error procesando blob de grabación:', e);
          resolve(null);
        }
      };

      try {
        this.mediaRecorder.stop();
      } catch (e) {
        this.stopStreams();
        resolve(null);
      }
    });
  }
};

// ==============================================================================
// 7.2 MÓDULO DE GESTIÓN Y ADJUNCIÓN DE ARCHIVO EXCEL (.XLSX)
// ==============================================================================
function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

async function downloadCandidateExcelFile(excelMeta, candidateName, candidateCedula) {
  if (!excelMeta) return;
  const safeName = (candidateName || 'Candidato').replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ_-]/g, '_');
  const originalName = excelMeta.nombre || 'calculos_nomina.xlsx';
  const downloadFileName = `Prueba_Excel_${candidateCedula || '000'}_${safeName}_${originalName}`;

  if (excelMeta.data_base64) {
    try {
      const parts = excelMeta.data_base64.split(';base64,');
      const contentType = parts[0].split(':')[1] || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      const byteCharacters = atob(parts[1]);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: contentType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = downloadFileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast('Descarga Iniciada', `Descargando libro Excel de ${candidateName}...`, 'success');
      return;
    } catch (e) {
      console.error('Error al decodificar archivo Excel base64:', e);
    }
  }

  if (excelMeta.url) {
    try {
      const resp = await fetch(excelMeta.url);
      if (resp.ok) {
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = downloadFileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        showToast('Descarga Iniciada', `Descargando libro Excel de ${candidateName}...`, 'success');
        return;
      }
    } catch (e) {
      console.warn('Descarga blob falló, usando enlace directo:', e);
    }

    const link = document.createElement('a');
    link.href = excelMeta.url;
    link.target = '_blank';
    link.download = downloadFileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Descarga Iniciada', 'Abriendo libro Excel...', 'success');
  }
}

async function uploadExcelToSupabaseStorage(file, cedula) {
  if (!supabaseClient || !file) return null;
  const safeOriginal = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const objectPath = `excel_${cedula || 'cand'}_${Date.now()}_${safeOriginal}`;
  const contentType = file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  for (const bucketName of ['archivos-pruebas', 'grabaciones-pruebas']) {
    try {
      const { data, error } = await supabaseClient
        .storage
        .from(bucketName)
        .upload(objectPath, file, {
          contentType,
          cacheControl: '3600',
          upsert: false
        });

      if (!error && data) {
        const { data: urlData } = supabaseClient
          .storage
          .from(bucketName)
          .getPublicUrl(objectPath);
        if (urlData && urlData.publicUrl) {
          return {
            url: urlData.publicUrl,
            storage_bucket: bucketName,
            storage_path: objectPath
          };
        }
      }
    } catch (err) {
      console.warn(`Intento de subida Excel a ${bucketName} no disponible:`, err);
    }
  }
  return null;
}

async function handleExcelFileSelected(file) {
  if (!file) return;

  const lastDot = file.name.lastIndexOf('.');
  const validExts = ['.xlsx', '.xls', '.xlsm', '.csv'];
  const ext = lastDot !== -1 ? file.name.slice(lastDot).toLowerCase() : '';
  if (!validExts.includes(ext)) {
    showToast('Formato No Válido', 'Solo se admiten libros de Excel (.xlsx, .xls, .xlsm) o archivos .csv.', 'warning');
    return;
  }

  const maxBytes = 25 * 1024 * 1024; // 25 MB
  if (file.size > maxBytes) {
    showToast('Archivo Muy Pesado', 'El archivo no puede exceder los 25 MB.', 'warning');
    return;
  }

  try {
    showToast('Cargando Excel', 'Subiendo y vinculando archivo de trabajo...', 'info');

    const cedula = AppState.currentCandidate ? AppState.currentCandidate.cedula : '000';
    const storageResult = await uploadExcelToSupabaseStorage(file, cedula);

    let base64 = null;
    if (!storageResult) {
      // Fallback seguro si el bucket aún no admite Excel: proteger límite de 4.5 MB de Vercel
      const maxFallbackBytes = 3 * 1024 * 1024; // 3 MB en binario (~4 MB en Base64)
      if (file.size > maxFallbackBytes) {
        showToast(
          'Archivo Excede Límite Directo (3 MB)',
          'Comprima o reduzca el tamaño de su libro Excel a menos de 3 MB (o habilite el bucket archivos-pruebas en Supabase).',
          'warning'
        );
        if (DOM.inputExcelFile) DOM.inputExcelFile.value = '';
        return;
      }
      base64 = await readFileAsBase64(file);
    }

    AppState.attachedExcelFile = {
      name: file.name,
      size: file.size,
      type: file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      url: storageResult ? storageResult.url : null,
      storage_bucket: storageResult ? storageResult.storage_bucket : null,
      storage_path: storageResult ? storageResult.storage_path : null,
      base64: base64,
      uploadedAt: new Date().toISOString()
    };
    AppState.excelDirty = true;

    // Actualizar vista previa en el cuestionario
    if (DOM.dropzonePrompt) DOM.dropzonePrompt.classList.add('hidden');
    if (DOM.filePreviewCard) DOM.filePreviewCard.classList.remove('hidden');
    if (DOM.previewFileName) DOM.previewFileName.textContent = file.name;
    if (DOM.previewFileSize) {
      const sizeStr = file.size >= 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
        : `${(file.size / 1024).toFixed(1)} KB`;
      DOM.previewFileSize.textContent = sizeStr;
    }

    showToast('Excel Adjunto', `Archivo "${file.name}" cargado exitosamente.`, 'success');
    triggerAutosave();
  } catch (err) {
    console.error('Error procesando archivo Excel:', err);
    showToast('Error', 'No se pudo procesar el archivo seleccionado.', 'error');
  }
}

function setupExcelUploadHandlers() {
  if (!DOM.excelDropZone) return;

  const triggerFileInput = () => {
    if (DOM.inputExcelFile) DOM.inputExcelFile.click();
  };

  DOM.excelDropZone.addEventListener('click', (e) => {
    if (e.target && e.target.closest('#btnRemoveExcelFile')) return;
    triggerFileInput();
  });

  if (DOM.btnBrowseExcel) {
    DOM.btnBrowseExcel.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerFileInput();
    });
  }

  if (DOM.inputExcelFile) {
    DOM.inputExcelFile.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) {
        handleExcelFileSelected(file);
      }
    });
  }

  // Quitar archivo
  if (DOM.btnRemoveExcelFile) {
    DOM.btnRemoveExcelFile.addEventListener('click', (e) => {
      e.stopPropagation();
      AppState.attachedExcelFile = null;
      AppState.excelDirty = true;
      if (DOM.inputExcelFile) DOM.inputExcelFile.value = '';
      if (DOM.filePreviewCard) DOM.filePreviewCard.classList.add('hidden');
      if (DOM.dropzonePrompt) DOM.dropzonePrompt.classList.remove('hidden');
      showToast('Archivo Removido', 'Se ha retirado el archivo Excel adjunto.', 'info');
      triggerAutosave();
    });
  }

  // Arrastrar y Soltar (Drag & Drop)
  ['dragenter', 'dragover'].forEach(evtName => {
    DOM.excelDropZone.addEventListener(evtName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      DOM.excelDropZone.classList.add('dragover');
    });
  });

  ['dragleave', 'drop'].forEach(evtName => {
    DOM.excelDropZone.addEventListener(evtName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      DOM.excelDropZone.classList.remove('dragover');
    });
  });

  DOM.excelDropZone.addEventListener('drop', (e) => {
    const dt = e.dataTransfer;
    if (dt && dt.files && dt.files.length > 0) {
      handleExcelFileSelected(dt.files[0]);
    }
  });
}

// ==============================================================================
// 8. GESTIÓN DEL CUESTIONARIO Y RESPUESTAS
// ==============================================================================
function collectCurrentAnswers(options = {}) {
  const { includeExcelPayload = false } = options;
  const answers = {};
  if (!DOM.technicalExamForm) return answers;

  const inputs = DOM.technicalExamForm.querySelectorAll('input:not([type="file"]), textarea');
  inputs.forEach(input => {
    if (input.name && input.id) {
      answers[input.id] = input.value.trim();
    }
  });

  // Adjuntar metadatos del archivo Excel optimizados:
  // - Si está en Supabase Storage (URL ligera), siempre se incluye sin peso extra.
  // - Si usa Base64 de respaldo, solo se envía cuando cambió (excelDirty) o al finalizar (includeExcelPayload),
  //   evitando re-subir megabytes en cada pulsación de tecla durante el autoguardado.
  if (AppState.attachedExcelFile) {
    if (AppState.attachedExcelFile.url) {
      answers._archivo_excel = {
        nombre: AppState.attachedExcelFile.name,
        tamano: AppState.attachedExcelFile.size,
        tipo: AppState.attachedExcelFile.type,
        fecha_subida: AppState.attachedExcelFile.uploadedAt,
        url: AppState.attachedExcelFile.url,
        storage_bucket: AppState.attachedExcelFile.storage_bucket,
        storage_path: AppState.attachedExcelFile.storage_path
      };
    } else if (AppState.excelDirty || includeExcelPayload) {
      answers._archivo_excel = {
        nombre: AppState.attachedExcelFile.name,
        tamano: AppState.attachedExcelFile.size,
        tipo: AppState.attachedExcelFile.type,
        fecha_subida: AppState.attachedExcelFile.uploadedAt,
        data_base64: AppState.attachedExcelFile.base64
      };
    }
  } else if (AppState.excelDirty || includeExcelPayload) {
    answers._archivo_excel = null;
  }

  if (ExamTimer.startTime) {
    answers._exam_start_time = ExamTimer.startTime;
  }
  if (AppState.candidateMeta) {
    answers._candidato = AppState.candidateMeta;
  }
  return answers;
}

function updateProgress() {
  if (!DOM.technicalExamForm) return;

  const inputs = DOM.technicalExamForm.querySelectorAll('input:not([type="file"]), textarea');
  let answered = 0;
  inputs.forEach(input => {
    if (input.value && input.value.trim().length > 0) {
      answered++;
    }
  });

  const percentage = Math.round((answered / TOTAL_QUESTIONS_COUNT) * 100);
  if (DOM.answeredQuestionsCount) {
    DOM.answeredQuestionsCount.textContent = answered;
  }
  if (DOM.examProgressBar) {
    DOM.examProgressBar.style.width = `${percentage}%`;
  }
}

function triggerAutosave() {
  if (!AppState.isExamActive || AppState.isBlocked || !AppState.currentCandidate) return;

  clearTimeout(AppState.autosaveTimer);
  AppState.autosaveTimer = setTimeout(async () => {
    const wasExcelDirty = AppState.excelDirty;
    const currentAnswers = collectCurrentAnswers({ includeExcelPayload: false });
    updateProgress();

    if (DOM.autosaveIndicator) {
      DOM.autosaveIndicator.classList.add('saving');
    }

    try {
      const serverSave = await DatabaseService.candidateAction('autosave', {
        cedula: AppState.currentCandidate.cedula,
        answers: currentAnswers
      });
      if (!serverSave) {
        const fallbackAnswers = collectCurrentAnswers({ includeExcelPayload: true });
        await DatabaseService.updateCandidate(AppState.currentCandidate.cedula, {
          respuestas: fallbackAnswers
        });
      }
      if (wasExcelDirty && !(serverSave && serverSave._error)) {
        AppState.excelDirty = false;
      }
      if (DOM.autosaveIndicator) {
        DOM.autosaveIndicator.classList.remove('saving');
      }
    } catch (err) {
      console.warn('Error en autosave:', err);
    }
  }, 1000);
}

// ==============================================================================
// 9. VISTAS Y TRANSICIONES DE PANTALLA
// ==============================================================================
function hideAllViews() {
  [
    DOM.viewIdentification,
    DOM.viewExam,
    DOM.viewBlocked,
    DOM.viewFinished,
    DOM.viewAdmin
  ].forEach(v => {
    if (v) v.classList.add('hidden');
  });
}

function renderBlockedView(data) {
  hideAllViews();
  if (DOM.viewBlocked) {
    DOM.blockedCandidateName.textContent = data.nombre || 'Candidato';
    DOM.blockedCandidateCedula.textContent = data.cedula || '---';
    DOM.blockedTimestamp.textContent = formatDate(data.fecha || new Date());
    DOM.blockedReasonText.textContent = data.motivo_bloqueo || 'Violación de las normas antifraude';
    DOM.viewBlocked.classList.remove('hidden');
  }
}

function renderFinishedView(data) {
  hideAllViews();
  ExamTimer.stop();
  if (DOM.viewFinished) {
    DOM.finishedCandidateName.textContent = data.nombre || 'Candidato';
    DOM.finishedCandidateCedula.textContent = data.cedula || '---';
    DOM.finishedDate.textContent = formatDate(data.fecha || new Date());
    DOM.viewFinished.classList.remove('hidden');
  }
}

function startExamView(candidate, existingAnswers = {}, remainingSeconds = null) {
  hideAllViews();
  AppState.currentCandidate = candidate;
  AppState.isExamActive = true;
  AppState.isBlocked = false;

  // Restaurar metadatos del candidato si existían en respuestas
  if (existingAnswers && existingAnswers._candidato) {
    AppState.candidateMeta = existingAnswers._candidato;
  } else if (candidate.respuestas && candidate.respuestas._candidato) {
    AppState.candidateMeta = candidate.respuestas._candidato;
  }

  if (DOM.headerCandidateName) DOM.headerCandidateName.textContent = candidate.nombre;
  if (DOM.headerCandidateCedula) DOM.headerCandidateCedula.textContent = candidate.cedula;

  // Restaurar respuestas si existían
  if (existingAnswers && typeof existingAnswers === 'object') {
    Object.keys(existingAnswers).forEach(key => {
      if (key.startsWith('_')) return;
      const field = document.getElementById(key);
      if (field) {
        field.value = existingAnswers[key];
      }
    });
  }

  // Restaurar archivo Excel adjunto si existía
  const savedExcel = (existingAnswers && existingAnswers._archivo_excel) || (candidate.respuestas && candidate.respuestas._archivo_excel);
  if (savedExcel) {
    AppState.attachedExcelFile = {
      name: savedExcel.nombre,
      size: savedExcel.tamano,
      type: savedExcel.tipo,
      uploadedAt: savedExcel.fecha_subida,
      url: savedExcel.url || candidate.archivo_excel_url || null,
      storage_bucket: savedExcel.storage_bucket || null,
      storage_path: savedExcel.storage_path || null,
      base64: savedExcel.data_base64 || null
    };
    AppState.excelDirty = false;
    if (DOM.dropzonePrompt) DOM.dropzonePrompt.classList.add('hidden');
    if (DOM.filePreviewCard) DOM.filePreviewCard.classList.remove('hidden');
    if (DOM.previewFileName) DOM.previewFileName.textContent = savedExcel.nombre || 'archivo_adjunto.xlsx';
    if (DOM.previewFileSize && savedExcel.tamano) {
      const kb = (savedExcel.tamano / 1024).toFixed(1);
      DOM.previewFileSize.textContent = `${kb} KB`;
    }
  } else {
    AppState.attachedExcelFile = null;
    AppState.excelDirty = false;
    if (DOM.inputExcelFile) DOM.inputExcelFile.value = '';
    if (DOM.filePreviewCard) DOM.filePreviewCard.classList.add('hidden');
    if (DOM.dropzonePrompt) DOM.dropzonePrompt.classList.remove('hidden');
  }

  updateProgress();
  DOM.viewExam.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Iniciar temporizador sincronizado con el servidor
  let startTimeToUse = null;
  if (typeof remainingSeconds === 'number') {
    startTimeToUse = Date.now() - ((ExamTimer.TOTAL_DURATION_SECONDS - remainingSeconds) * 1000);
  } else {
    startTimeToUse = (existingAnswers && existingAnswers._exam_start_time)
      || (candidate.respuestas && candidate.respuestas._exam_start_time)
      || null;
  }
  ExamTimer.init(candidate.cedula, startTimeToUse);

  // Historial para capturar intento de navegación atrás
  try {
    history.pushState({ inExam: true }, '', window.location.href);
  } catch (e) {}

  // ACTIVAR EL SISTEMA ANTIFRAUDE Y PANTALLA COMPLETA OBLIGATORIA
  AntiFraudSystem.activate();
  requestFullScreenMode();
}

// ==============================================================================
// 10. CONTROLADOR DE IDENTIFICACIÓN DE CANDIDATO
// ==============================================================================
async function handleCandidateLogin(e) {
  e.preventDefault();

  const nombres = DOM.candidateNombres ? DOM.candidateNombres.value.trim() : '';
  const apellidos = DOM.candidateApellidos ? DOM.candidateApellidos.value.trim() : '';
  const cedula = DOM.candidateCedula ? sanitizeCedula(DOM.candidateCedula.value) : '';
  const email = DOM.candidateEmail ? DOM.candidateEmail.value.trim() : '';
  const birthDate = DOM.candidateBirthDate ? DOM.candidateBirthDate.value.trim() : '';

  if (!nombres || nombres.length < 2) {
    showToast('Validación', 'Por favor ingrese sus nombres completos.', 'warning');
    if (DOM.candidateNombres) DOM.candidateNombres.focus();
    return;
  }

  if (!apellidos || apellidos.length < 2) {
    showToast('Validación', 'Por favor ingrese sus apellidos completos.', 'warning');
    if (DOM.candidateApellidos) DOM.candidateApellidos.focus();
    return;
  }

  if (!cedula || cedula.length < 6) {
    showToast('Validación', 'La cédula debe contener al menos 6 dígitos numéricos sin puntos ni espacios.', 'warning');
    if (DOM.candidateCedula) DOM.candidateCedula.focus();
    return;
  }

  // Validación de Correo Electrónico
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email)) {
    showToast('Validación', 'Por favor ingrese un correo electrónico válido.', 'warning');
    if (DOM.candidateEmail) DOM.candidateEmail.focus();
    return;
  }

  // Validación de Fecha de Nacimiento (Estricta: no futura y mínimo 18 años cumplidos)
  if (!birthDate) {
    showToast('Validación', 'Por favor seleccione su fecha de nacimiento.', 'warning');
    if (DOM.candidateBirthDate) DOM.candidateBirthDate.focus();
    return;
  }

  const birth = new Date(birthDate + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (isNaN(birth.getTime())) {
    showToast('Fecha Inválida', 'Por favor ingrese una fecha de nacimiento válida.', 'warning');
    if (DOM.candidateBirthDate) DOM.candidateBirthDate.focus();
    return;
  }

  if (birth > today) {
    showToast('Fecha No Permitida', 'La fecha de nacimiento no puede ser una fecha futura (mañana o posterior).', 'error');
    if (DOM.candidateBirthDate) {
      DOM.candidateBirthDate.focus();
      DOM.candidateBirthDate.classList.add('input-error');
    }
    return;
  }

  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }

  if (age < 18) {
    showToast(
      'Mayoría de Edad Requerida',
      `Debe ser mayor de edad (mínimo 18 años cumplidos) para participar en la prueba técnica laboral. Edad calculada: ${age} años.`,
      'error'
    );
    if (DOM.candidateBirthDate) {
      DOM.candidateBirthDate.focus();
      DOM.candidateBirthDate.classList.add('input-error');
    }
    return;
  }

  if (age > 95) {
    showToast('Fecha No Válida', 'Por favor ingrese una fecha de nacimiento válida (la edad no puede ser superior a 95 años).', 'warning');
    if (DOM.candidateBirthDate) DOM.candidateBirthDate.focus();
    return;
  }

  if (!DOM.acceptSupervisionCheck || !DOM.acceptSupervisionCheck.checked) {
    const box = document.getElementById('securityWarningBox');
    if (box) {
      box.classList.remove('shake-attention');
      void box.offsetWidth;
      box.classList.add('shake-attention');
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    showToast(
      'Casilla Obligatoria Requerida',
      'Debe marcar la casilla confirmando que leyó las normas vigentes (uso autorizado de Excel local, grabación continua de toda la pantalla y prohibición estricta de IAs o buscadores) para comenzar.',
      'warning'
    );
    if (DOM.acceptSupervisionCheck) DOM.acceptSupervisionCheck.focus();
    return;
  }

  // Validación de Consentimiento Ley 1581 de 2012 (Protección de datos y grabación de audio/pantalla)
  if (!DOM.acceptDataProtectionCheck || !DOM.acceptDataProtectionCheck.checked) {
    const box = document.getElementById('securityWarningBox');
    if (box) {
      box.classList.remove('shake-attention');
      void box.offsetWidth;
      box.classList.add('shake-attention');
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    showToast(
      'Autorización Ley 1581 Requerida',
      'Debe autorizar el tratamiento de datos personales, grabación de pantalla y registro de audio ambiental conforme a la Ley 1581 de 2012 para poder presentar la prueba.',
      'warning'
    );
    if (DOM.acceptDataProtectionCheck) DOM.acceptDataProtectionCheck.focus();
    return;
  }

  const cleanNombreTrimmed = `${nombres} ${apellidos}`.replace(/\s+/g, ' ').trim();
  const fullName = cleanNombreTrimmed;
  const candidateInfo = {
    nombres,
    apellidos,
    cedula,
    correo: email.toLowerCase(),
    fecha_nacimiento: birthDate,
    terminos_aceptados: true,
    autorizacion_datos: true,
    fecha_aceptacion_terminos: new Date().toISOString()
  };
  AppState.candidateMeta = candidateInfo;

  // 1. Solicitar permisos de pantalla completa INMEDIATAMENTE dentro del gesto de clic del usuario
  // (Evita que Chrome/Edge/Firefox bloqueen getDisplayMedia si el servidor tarda >5s en responder,
  //  y evita iniciar el cronómetro de 90 min antes de que el candidato comparta "Toda la pantalla").
  const btnStart = document.getElementById('btnStartExam');
  if (btnStart) btnStart.disabled = true;

  try {
    try {
      showToast('Supervisión de Pantalla', 'Seleccione la pestaña "Toda la pantalla" y presione Compartir...', 'info');
      await ScreenAudioRecorder.requestPermissionsAndStart();
    } catch (mediaErr) {
      console.warn('Permisos de grabación denegados o no compatibles:', mediaErr);
      let msg = 'Debe autorizar compartir toda la pantalla y micrófono para cumplir el protocolo antifraude y la Ley 1581.';
      if (mediaErr && mediaErr.code === 'NOT_FULL_MONITOR') {
        msg = 'Debe seleccionar obligatoriamente la pestaña "Toda la pantalla" (no una pestaña ni una ventana individual) para supervisar el uso de Excel.';
      } else if (mediaErr && mediaErr.code === 'UNSUPPORTED_DEVICE') {
        msg = 'Debe abrir la prueba desde un computador (PC o portátil) usando Google Chrome o Microsoft Edge (no se permite celular ni tablet).';
      }
      showToast('Compartir Toda la Pantalla es Obligatorio', msg, 'error');
      return;
    }

    // 2. Consultar y registrar estado en el backend seguro /api/candidate
    showToast('Verificando', 'Validando identidad y habilitando evaluación...', 'info');

    const serverCheck = await DatabaseService.candidateAction('check-or-start', {
      cedula,
      nombre: fullName,
      meta: candidateInfo
    });

    if (serverCheck) {
      // Manejo de errores de validación de negocio (duplicados de correo/nombre, BD despertando, etc.)
      if (serverCheck._error) {
        ScreenAudioRecorder.stopStreams();
        ScreenAudioRecorder.isRecording = false;
        showToast('Aviso del Sistema', serverCheck.error, 'error');
        if (serverCheck.field === 'correo' && DOM.candidateEmail) {
          DOM.candidateEmail.focus();
          DOM.candidateEmail.classList.add('input-error');
        } else if (serverCheck.field === 'nombre' && DOM.candidateNombres) {
          DOM.candidateNombres.focus();
          DOM.candidateNombres.classList.add('input-error');
        } else if (serverCheck.field === 'cedula' && DOM.candidateCedula) {
          DOM.candidateCedula.focus();
          DOM.candidateCedula.classList.add('input-error');
        }
        return;
      }

      if (serverCheck.status === 'BLOQUEADO') {
        ScreenAudioRecorder.stopStreams();
        ScreenAudioRecorder.isRecording = false;
        sessionStorage.setItem('LP_BLOCKED_CEDULA', serverCheck.cedula);
        sessionStorage.setItem('LP_BLOCKED_REASON', serverCheck.motivo);
        sessionStorage.setItem('LP_BLOCKED_NAME', serverCheck.nombre);
        sessionStorage.setItem('LP_BLOCKED_TIMESTAMP', serverCheck.fecha);
        renderBlockedView(serverCheck);
        return;
      }

      if (serverCheck.status === 'FINALIZADO') {
        ScreenAudioRecorder.stopStreams();
        ScreenAudioRecorder.isRecording = false;
        showToast('Prueba Ya Presentada', 'Usted ya completó y envió esta evaluación anteriormente.', 'warning');
        renderFinishedView(serverCheck);
        return;
      }

      if (serverCheck.status === 'EN_CURSO') {
        // Si el candidato había sido desbloqueado previamente por RR.HH., limpiar rastro local
        if (sessionStorage.getItem('LP_BLOCKED_CEDULA') === cedula) {
          sessionStorage.removeItem('LP_BLOCKED_CEDULA');
          sessionStorage.removeItem('LP_BLOCKED_REASON');
          sessionStorage.removeItem('LP_BLOCKED_NAME');
          sessionStorage.removeItem('LP_BLOCKED_TIMESTAMP');
        }

        if (serverCheck.resuming) {
          showToast('Reanudando', 'Continuando examen en progreso...', 'info');
        }
        startExamView({
          nombre: serverCheck.nombre || fullName,
          cedula: serverCheck.cedula || cedula
        }, serverCheck.respuestas || {}, serverCheck.remainingSeconds);
        return;
      }
    }

    // Fallback local si la API estuviera desconectada (entorno estático de desarrollo)
    const allLocal = await DatabaseService.getAllCandidates();
    const cleanMail = email.toLowerCase();
    const cleanNormName = fullName.toLowerCase().replace(/\s+/g, ' ');

    const dupEmail = (allLocal || []).find(c => {
      const cMail = (c.correo || (c.respuestas && c.respuestas._candidato && c.respuestas._candidato.correo) || '').toLowerCase();
      return c.cedula !== cedula && cMail === cleanMail;
    });
    if (dupEmail) {
      ScreenAudioRecorder.stopStreams();
      ScreenAudioRecorder.isRecording = false;
      showToast('Correo Ya Registrado', 'El correo electrónico ya se encuentra registrado por otro candidato en la plataforma.', 'error');
      if (DOM.candidateEmail) {
        DOM.candidateEmail.focus();
        DOM.candidateEmail.classList.add('input-error');
      }
      return;
    }

    const dupName = (allLocal || []).find(c => {
      const cName = (c.nombre || '').toLowerCase().replace(/\s+/g, ' ');
      return c.cedula !== cedula && cName === cleanNormName;
    });
    if (dupName) {
      ScreenAudioRecorder.stopStreams();
      ScreenAudioRecorder.isRecording = false;
      showToast('Nombre Ya Registrado', 'Los nombres y apellidos ya se encuentran registrados en la convocatoria con otro número de documento.', 'error');
      if (DOM.candidateNombres) {
        DOM.candidateNombres.focus();
        DOM.candidateNombres.classList.add('input-error');
      }
      return;
    }

    const existing = await DatabaseService.getByCedula(cedula);

    if (existing) {
      if (existing.estado === 'BLOQUEADO') {
        ScreenAudioRecorder.stopStreams();
        ScreenAudioRecorder.isRecording = false;
        renderBlockedView(existing);
        return;
      }
      if (existing.estado === 'FINALIZADO') {
        ScreenAudioRecorder.stopStreams();
        ScreenAudioRecorder.isRecording = false;
        showToast('Prueba Ya Presentada', 'Usted ya completó y envió esta evaluación anteriormente.', 'warning');
        renderFinishedView(existing);
        return;
      }
      if (existing.estado === 'EN_CURSO') {
        startExamView(existing, existing.respuestas || {});
        return;
      }
    }

    const newRecord = {
      nombre: fullName,
      cedula: cedula,
      correo: cleanMail,
      estado: 'EN_CURSO',
      motivo_bloqueo: null,
      respuestas: { _candidato: candidateInfo },
      autorizacion_datos: true
    };
    const saved = await DatabaseService.insertCandidate(newRecord);
    startExamView(saved || newRecord);

  } catch (err) {
    ScreenAudioRecorder.stopStreams();
    ScreenAudioRecorder.isRecording = false;
    console.error('Error al procesar inicio de candidato:', err);
    showToast('Error', 'No se pudo conectar con el sistema de evaluación. Intente nuevamente.', 'error');
  } finally {
    if (btnStart) btnStart.disabled = false;
  }
}

// ==============================================================================
// 11. FINALIZACIÓN Y ENVÍO DEL EXAMEN
// ==============================================================================
async function handleSubmitExam(isAutoSubmit = false) {
  if (!AppState.isExamActive || AppState.isBlocked) return;

  const currentAnswers = collectCurrentAnswers({ includeExcelPayload: true });
  const answeredCount = Object.keys(currentAnswers).filter(k => !k.startsWith('_') && typeof currentAnswers[k] === 'string' && currentAnswers[k].length > 0).length;

  if (!isAutoSubmit) {
    AntiFraudSystem.pause();
    const confirmMsg = answeredCount < TOTAL_QUESTIONS_COUNT
      ? `Ha respondido ${answeredCount} de las ${TOTAL_QUESTIONS_COUNT} preguntas. ¿Está seguro de enviar su prueba técnica ahora? No podrá modificarla después.`
      : `Ha completado las ${TOTAL_QUESTIONS_COUNT} preguntas. ¿Desea enviar y finalizar su prueba técnica de manera definitiva?`;

    const confirmed = window.confirm(confirmMsg);
    if (!confirmed) {
      AntiFraudSystem.resume();
      return;
    }
  }

  if (DOM.btnSubmitExam) {
    DOM.btnSubmitExam.disabled = true;
  }

  // Desactivar definitivamente el antifraude y detener el cronómetro
  AppState.isExamActive = false;
  AntiFraudSystem.deactivate();
  ExamTimer.stop();
  exitFullScreenMode();

  showToast('Enviando', 'Guardando respuestas finales en el sistema...', 'info');

  const candidateCedula = AppState.currentCandidate ? AppState.currentCandidate.cedula : '';

  try {
    const serverSubmit = await DatabaseService.candidateAction('submit', {
      cedula: candidateCedula,
      answers: currentAnswers
    });

    if (!serverSubmit) {
      await DatabaseService.updateCandidate(candidateCedula, {
        estado: 'FINALIZADO',
        respuestas: currentAnswers
      });
    }

    AppState.excelDirty = false;

    renderFinishedView({
      nombre: AppState.currentCandidate ? AppState.currentCandidate.nombre : '',
      cedula: candidateCedula,
      fecha: new Date().toISOString()
    });

    // Subir grabación optimizada con protección contra cierre accidental de pestaña (Ley 1581)
    if (typeof ScreenAudioRecorder !== 'undefined' && candidateCedula) {
      await syncRecordingWithUnloadGuard(candidateCedula, 'finished');
    }
  } catch (err) {
    console.error('Error al finalizar examen:', err);
    showToast('Error', 'Hubo un inconveniente al guardar las respuestas finales.', 'error');
  } finally {
    if (DOM.btnSubmitExam) {
      DOM.btnSubmitExam.disabled = false;
    }
  }
}

// ==============================================================================
// 12. VISTA ADMINISTRADOR (PANEL DE CONTROL DE PAOLA)
// ==============================================================================
let candidateToReset = null;

async function loadAdminData() {
  if (DOM.btnRefreshAdminTable) {
    DOM.btnRefreshAdminTable.classList.add('is-refreshing');
  }

  try {
    const candidates = await DatabaseService.getAllCandidates();
    AppState.adminData = candidates;
    renderAdminDashboard();
  } catch (err) {
    console.error('Error al cargar datos de administración:', err);
    showToast('Error', 'No fue posible obtener los registros de candidatos.', 'error');
  } finally {
    if (DOM.btnRefreshAdminTable) {
      setTimeout(() => DOM.btnRefreshAdminTable.classList.remove('is-refreshing'), 500);
    }
  }
}

function renderAdminDashboard() {
  const data = AppState.adminData || [];

  // 1. Calcular Métricas
  const total = data.length;
  const finalized = data.filter(c => c.estado === 'FINALIZADO').length;
  const inProgress = data.filter(c => c.estado === 'EN_CURSO').length;
  const blocked = data.filter(c => c.estado === 'BLOQUEADO').length;

  if (DOM.statTotalCandidates) DOM.statTotalCandidates.textContent = total;
  if (DOM.statFinalizedCandidates) DOM.statFinalizedCandidates.textContent = finalized;
  if (DOM.statInProgressCandidates) DOM.statInProgressCandidates.textContent = inProgress;
  if (DOM.statBlockedCandidates) DOM.statBlockedCandidates.textContent = blocked;

  // 2. Filtrar y Buscar
  let filtered = data.filter(candidate => {
    // Filtro por Estado
    if (AppState.adminFilter !== 'ALL' && candidate.estado !== AppState.adminFilter) {
      return false;
    }
    // Búsqueda por Texto
    if (AppState.adminSearchQuery) {
      const q = AppState.adminSearchQuery.toLowerCase();
      const matchName = (candidate.nombre || '').toLowerCase().includes(q);
      const matchCedula = (candidate.cedula || '').toLowerCase().includes(q);
      const candMail = candidate.correo || (candidate.respuestas && candidate.respuestas._candidato && candidate.respuestas._candidato.correo) || '';
      const matchEmail = candMail.toLowerCase().includes(q);
      return matchName || matchCedula || matchEmail;
    }
    return true;
  });

  // 3. Renderizar Tabla
  if (!DOM.adminTableBody) return;

  if (filtered.length === 0) {
    DOM.adminTableBody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center py-8 text-muted">
          No se encontraron registros de candidatos que coincidan con el criterio seleccionado.
        </td>
      </tr>
    `;
    return;
  }

  DOM.adminTableBody.innerHTML = filtered.map(item => {
    let statusBadge = '';
    if (item.estado === 'FINALIZADO') {
      statusBadge = `<span class="badge badge-success"><span class="badge-dot"></span>FINALIZADO</span>`;
    } else if (item.estado === 'EN_CURSO') {
      statusBadge = `<span class="badge badge-info"><span class="badge-dot"></span>EN CURSO</span>`;
    } else {
      statusBadge = `<span class="badge badge-danger"><span class="badge-dot"></span>BLOQUEADO</span>`;
    }

    const ansObj = item.respuestas || {};
    const candidateMeta = ansObj._candidato ? ansObj._candidato : {};
    const email = candidateMeta.correo || item.correo || '';
    const birth = candidateMeta.fecha_nacimiento || '';

    const answeredCount = Object.keys(EXAM_QUESTIONS_MAP).filter(qKey => {
      const val = ansObj[qKey];
      return typeof val === 'string' && val.trim().length > 0;
    }).length;
    const progressPct = Math.round((answeredCount / TOTAL_QUESTIONS_COUNT) * 100);

    const gradingData = ansObj._calificacion ? ansObj._calificacion : null;
    let scorePillHtml = '';
    if (gradingData && typeof gradingData.porcentaje === 'number') {
      const pct = gradingData.porcentaje;
      const pillClass = pct >= 75 ? 'high' : (pct >= 50 ? 'mid' : 'low');
      scorePillHtml = `<div style="margin-top:6px;"><span class="score-pill-table ${pillClass}">⭐ Calificación: ${pct}% (${gradingData.puntos}/38)</span></div>`;
    }

    const hasExcel = Boolean(item.archivo_excel_url || ansObj._archivo_excel);
    const isResetEligible = item.estado === 'BLOQUEADO' || item.estado === 'EN_CURSO';

    return `
      <tr data-cedula="${item.cedula}">
        <td>${formatDate(item.fecha)}</td>
        <td>
          <div class="candidate-cell">
            <span class="candidate-cell-name">${escapeHtml(item.nombre)}</span>
            <span class="candidate-cell-cedula">C.C. <strong>${escapeHtml(item.cedula)}</strong></span>
            ${email ? `<span class="candidate-cell-sub">✉️ ${escapeHtml(email)}</span>` : ''}
            ${birth ? `<span class="candidate-cell-sub">🎂 F. Nac: ${escapeHtml(birth)}</span>` : ''}
          </div>
        </td>
        <td>
          <div class="table-progress-wrap">
            <div class="table-progress-label">
              <strong>${answeredCount} / ${TOTAL_QUESTIONS_COUNT}</strong>
              <span>${progressPct}%</span>
            </div>
            <div class="table-progress-track">
              <div class="table-progress-fill" style="width: ${progressPct}%;"></div>
            </div>
          </div>
        </td>
        <td>
          ${statusBadge}
          ${scorePillHtml}
          ${hasExcel ? `<div style="margin-top:4px;"><span class="badge-excel" title="El candidato adjuntó libro de cálculo en Excel">📊 Excel Adjunto</span></div>` : ''}
        </td>
        <td>
          ${item.motivo_bloqueo
            ? `<span class="reason-tag">${escapeHtml(item.motivo_bloqueo)}</span>`
            : `<span class="text-muted text-xs">Sin incidencias</span>`
          }
        </td>
        <td class="text-right">
          <div class="table-actions">
            <button type="button" class="btn btn-secondary btn-sm btn-view-responses" data-cedula="${item.cedula}" title="Ver respuestas y calificar">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              <span>Ver / Calificar</span>
            </button>
            ${isResetEligible ? `
              <button type="button" class="btn btn-secondary btn-sm btn-reset-candidate" data-cedula="${item.cedula}" data-name="${escapeHtml(item.nombre)}" data-mode="unlock" title="Desbloquear y permitir presentar de nuevo">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2.5 2v6h6M21.5 22v-6h-6"/><path d="M22 11.5A10 10 0 0 0 3.2 7.2M2 12.5a10 10 0 0 0 18.8 4.3"/></svg>
                <span>Desbloquear</span>
              </button>
            ` : ''}
            <button type="button" class="btn btn-sm btn-delete-candidate" data-cedula="${item.cedula}" data-name="${escapeHtml(item.nombre)}" data-mode="delete" title="Eliminar este registro de candidato">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
              <span>Eliminar</span>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  // Asociar eventos a los botones generados
  attachAdminTableActions();
}

function attachAdminTableActions() {
  document.querySelectorAll('.btn-view-responses').forEach(btn => {
    btn.addEventListener('click', () => {
      const cedula = btn.getAttribute('data-cedula');
      openResponsesModal(cedula);
    });
  });

  document.querySelectorAll('.btn-reset-candidate, .btn-delete-candidate').forEach(btn => {
    btn.addEventListener('click', () => {
      const cedula = btn.getAttribute('data-cedula');
      const name = btn.getAttribute('data-name');
      const mode = btn.getAttribute('data-mode') || 'delete';
      openConfirmResetModal(cedula, name, mode);
    });
  });
}

// ==============================================================================
// 12. SISTEMA CONFIDENCIAL DE REVISIÓN Y SOLUCIONARIO (SOLO PARA PAOLA)
// Las respuestas oficiales y criterios se consultan en tiempo real a /api/grade
// protegiéndolos de cualquier candidato que inspeccione el código.
// ==============================================================================
async function openResponsesModal(cedula, forceAutoGrade = false) {
  const candidate = AppState.adminData.find(c => c.cedula === cedula);
  if (!candidate) return;

  AppState.currentGradingCedula = cedula;

  const candidateMeta = (candidate.respuestas && candidate.respuestas._candidato) ? candidate.respuestas._candidato : {};
  const email = candidateMeta.correo || candidate.correo || 'No registrado';
  const birthDate = candidateMeta.fecha_nacimiento || 'No registrada';

  let ageText = '';
  if (birthDate && birthDate !== 'No registrada') {
    const bDate = new Date(birthDate + 'T00:00:00');
    if (!isNaN(bDate.getTime())) {
      const today = new Date();
      let age = today.getFullYear() - bDate.getFullYear();
      const m = today.getMonth() - bDate.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < bDate.getDate())) age--;
      ageText = ` (${age} años)`;
    }
  }

  DOM.modalCandidateNameTitle.textContent = candidate.nombre;
  DOM.modalCandidateMetaInfo.innerHTML = `
    <strong>C.C.:</strong> ${escapeHtml(candidate.cedula)} &nbsp;|&nbsp; 
    <strong>Correo:</strong> ${escapeHtml(email)} &nbsp;|&nbsp; 
    <strong>F. Nacimiento:</strong> ${escapeHtml(birthDate)}${ageText} &nbsp;|&nbsp; 
    <strong>Estado:</strong> ${escapeHtml(candidate.estado)} &nbsp;|&nbsp; 
    <strong>Fecha:</strong> ${formatDate(candidate.fecha)}
  `;

  const candidateExcelMeta = (candidate.respuestas && candidate.respuestas._archivo_excel)
    || (candidate.archivo_excel_url ? { nombre: 'calculos_nomina.xlsx', url: candidate.archivo_excel_url } : null);

  // Poblar Ficha Ejecutiva Oficial para Impresión y PDF
  const printDossier = document.getElementById('printDossierGrid');
  if (printDossier) {
    printDossier.innerHTML = `
      <div class="dossier-card">
        <div class="dossier-card-title">DATOS DEL CANDIDATO</div>
        <div class="dossier-grid-inner">
          <div class="dossier-row"><span class="dossier-label">Nombre Completo:</span> <strong class="dossier-val-name">${escapeHtml(candidate.nombre)}</strong></div>
          <div class="dossier-row"><span class="dossier-label">Cédula de Ciudadanía:</span> <strong class="dossier-val">${escapeHtml(candidate.cedula)}</strong></div>
          <div class="dossier-row"><span class="dossier-label">Correo Electrónico:</span> <span class="dossier-val">${escapeHtml(email)}</span></div>
          <div class="dossier-row"><span class="dossier-label">Fecha de Nacimiento:</span> <span class="dossier-val">${escapeHtml(birthDate)}${ageText}</span></div>
        </div>
      </div>
      <div class="dossier-card">
        <div class="dossier-card-title">REGISTRO DE LA EVALUACIÓN</div>
        <div class="dossier-grid-inner">
          <div class="dossier-row"><span class="dossier-label">Fecha y Hora de Examen:</span> <span class="dossier-val">${formatDate(candidate.fecha)}</span></div>
          <div class="dossier-row"><span class="dossier-label">Estado de la Prueba:</span> <span class="dossier-val-badge ${candidate.estado.toLowerCase()}">${escapeHtml(candidate.estado)}</span></div>
          <div class="dossier-row"><span class="dossier-label">Supervisión y Seguridad:</span> <span class="dossier-val">Grabación de pantalla, audio y cámara facial (Ley 1581/2012)</span></div>
          <div class="dossier-row"><span class="dossier-label">Hoja de Cálculo Excel:</span> <span class="dossier-val">${candidateExcelMeta ? `Adjuntado (${escapeHtml(candidateExcelMeta.nombre || 'archivo.xlsx')})` : 'No adjuntó archivo'}</span></div>
          <div class="dossier-row"><span class="dossier-label">Evaluador(a) Oficial:</span> <span class="dossier-val">Dirección de Talento Humano · Paola</span></div>
        </div>
      </div>
      <div class="dossier-card dossier-card-score">
        <div class="dossier-card-title">RESULTADO Y DICTAMEN FINAL</div>
        <div class="dossier-score-box">
          <div class="dossier-score-percentage" id="printScoreValue">Calculando...</div>
          <div class="dossier-score-decision" id="printScoreStatus">Pendiente de Calificación</div>
          <div class="dossier-score-note">Umbral mínimo de aprobación: 75% (29 / 38 preguntas)</div>
        </div>
      </div>
    `;
  }

  const printGenDate = document.getElementById('printGeneratedDate');
  if (printGenDate) {
    printGenDate.textContent = `Informe oficial emitido el ${new Date().toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short' })}`;
  }

  // Configuración de la grabación de pantalla y audio (Auditoría Ley 1581)
  if (candidate.grabacion_url) {
    if (DOM.modalRecordingCard) DOM.modalRecordingCard.classList.remove('hidden');
    if (DOM.modalRecordingPlayer) {
      DOM.modalRecordingPlayer.src = candidate.grabacion_url;
      DOM.modalRecordingPlayer.playbackRate = 1;
    }
    if (DOM.modalRecordingMeta) {
      const sizeMB = candidate.grabacion_size ? (candidate.grabacion_size / (1024 * 1024)).toFixed(1) + ' MB' : 'Disponible';
      DOM.modalRecordingMeta.textContent = `Archivo: ${sizeMB} | Consentimiento Ley 1581: Aceptado | Grabado a 1-2 FPS`;
    }
    // Botón de eliminar grabación para liberar espacio
    if (DOM.btnDeleteCandidateRecording) {
      DOM.btnDeleteCandidateRecording.onclick = async () => {
        if (!confirm(`¿Desea eliminar la grabación de video de ${candidate.nombre} para liberar almacenamiento en Supabase Storage (Ley 1581 de 2012)?`)) {
          return;
        }
        showToast('Liberando Espacio', 'Eliminando archivo de grabación de Supabase Storage...', 'info');
        const ok = await DatabaseService.deleteCandidateRecording(candidate.cedula);
        if (ok) {
          if (DOM.modalRecordingPlayer) {
            DOM.modalRecordingPlayer.pause();
            DOM.modalRecordingPlayer.src = '';
          }
          if (DOM.modalRecordingCard) DOM.modalRecordingCard.classList.add('hidden');
          candidate.grabacion_url = null;
          candidate.grabacion_size = null;
          showToast('Éxito', 'Grabación eliminada de Supabase Storage. Espacio liberado.', 'success');
        } else {
          showToast('Error', 'No se pudo eliminar la grabación.', 'error');
        }
      };
    }

    // Botón de alternar visualización (mostrar/ocultar) del reproductor
    if (DOM.btnToggleRecordingCollapse && DOM.recordingPlayerWrapper) {
      DOM.recordingPlayerWrapper.classList.remove('collapsed');
      DOM.btnToggleRecordingCollapse.textContent = 'Ocultar Video';
      DOM.btnToggleRecordingCollapse.onclick = () => {
        DOM.recordingPlayerWrapper.classList.toggle('collapsed');
        const isCollapsed = DOM.recordingPlayerWrapper.classList.contains('collapsed');
        DOM.btnToggleRecordingCollapse.textContent = isCollapsed ? 'Mostrar Video' : 'Ocultar Video';
      };
    }
  } else {
    if (DOM.modalRecordingCard) DOM.modalRecordingCard.classList.add('hidden');
    if (DOM.modalRecordingPlayer) {
      DOM.modalRecordingPlayer.pause();
      DOM.modalRecordingPlayer.src = '';
    }
  }

  // Configuración del archivo Excel adjunto del candidato
  const candidateExcel = candidateExcelMeta;
  if (candidateExcel && (candidateExcel.data_base64 || candidateExcel.url)) {
    if (DOM.modalExcelCard) DOM.modalExcelCard.classList.remove('hidden');
    if (DOM.modalExcelMeta) {
      const sizeText = candidateExcel.tamano ? (candidateExcel.tamano / 1024).toFixed(1) + ' KB' : 'Válido';
      DOM.modalExcelMeta.textContent = `Archivo: ${escapeHtml(candidateExcel.nombre || 'calculos.xlsx')} (${sizeText}) · Adjuntado para respaldar fórmulas`;
    }
    if (DOM.btnDownloadCandidateExcel) {
      DOM.btnDownloadCandidateExcel.onclick = () => {
        downloadCandidateExcelFile(candidateExcel, candidate.nombre, candidate.cedula);
      };
    }
  } else {
    if (DOM.modalExcelCard) DOM.modalExcelCard.classList.add('hidden');
  }

  const scrollContainer = document.getElementById('modalResponsesScrollContainer');
  if (scrollContainer && !forceAutoGrade) scrollContainer.scrollTop = 0;

  DOM.modalResponsesContent.innerHTML = `
    <div class="text-center py-12 text-muted">
      <div style="font-size:1.6rem; margin-bottom: 0.5rem;">🔒 Cargando Solucionario Oficial y Evaluación...</div>
      <p>Consultando de forma segura con el servidor confidencial de LOZADA &amp; PARTNERS SAS...</p>
    </div>
  `;
  DOM.responsesModal.classList.remove('hidden');

  const answers = candidate.respuestas || {};
  const savedGrades = (!forceAutoGrade && answers._calificacion && answers._calificacion.items)
    ? { ...answers._calificacion.items }
    : null;

  try {
    const data = await DatabaseService.getOrSaveGrade(cedula, answers, savedGrades, false);
    const evaluacion = data.evaluacion || {};
    const solucionario = data.solucionario || {};
    AppState.adminAnswerKey = solucionario;

    const activeGrades = savedGrades || (data.calificacion && data.calificacion.items) || {};

    if (DOM.labelToggleAnswerKey) {
      DOM.labelToggleAnswerKey.textContent = AppState.showAnswerKeyInModal
        ? 'Ocultar Solucionario Guía'
        : 'Mostrar Solucionario Guía';
    }

    const sections = {};
    Object.keys(EXAM_QUESTIONS_MAP).forEach(qKey => {
      const meta = EXAM_QUESTIONS_MAP[qKey];
      if (!sections[meta.section]) {
        sections[meta.section] = [];
      }
      const evalInfo = evaluacion[qKey] || {};
      sections[meta.section].push({
        key: qKey,
        title: meta.title,
        answer: answers[qKey] || '',
        guide: evalInfo.guide || solucionario[qKey] || '',
        grade: activeGrades[qKey] !== undefined ? activeGrades[qKey] : evalInfo.score,
        suggestedScore: evalInfo.score,
        reason: evalInfo.reason || ''
      });
    });

    let html = '';
    Object.keys(sections).forEach(sectionTitle => {
      html += `
        <div class="response-section-block">
          <div class="response-section-header">${escapeHtml(sectionTitle)}</div>
      `;

      sections[sectionTitle].forEach(item => {
        const hasAnswer = item.answer && item.answer.trim().length > 0;
        const g = item.grade;
        let gradeTagClass = 'pending';
        let gradeTagText = 'Sin calificar (0 / 1.0)';
        if (g === 1) {
          gradeTagClass = 'correct';
          gradeTagText = '✅ Correcta (1.0 / 1.0)';
        } else if (g === 0.5) {
          gradeTagClass = 'partial';
          gradeTagText = '⚠️ Parcial (0.5 / 1.0)';
        } else if (g === 0) {
          gradeTagClass = 'wrong';
          gradeTagText = '❌ Incorrecta (0.0 / 1.0)';
        }

        html += `
          <div class="response-item-row" data-qkey="${item.key}">
            <div class="response-q-title-row">
              <span class="response-q-title">${escapeHtml(item.title)}</span>
              <span class="print-grade-tag ${gradeTagClass}">${gradeTagText}</span>
            </div>
            <div class="response-q-answer ${hasAnswer ? '' : 'empty'}">
              <span class="answer-badge-label">Respuesta del Candidato:</span>
              <div class="answer-text-content">${hasAnswer ? escapeHtml(item.answer) : '[Sin respuesta registrada por el candidato]'}</div>
            </div>
            <div class="answer-key-guide-box ${AppState.showAnswerKeyInModal ? '' : 'hidden'}">
              <strong>💡 Criterio / Solucionario Oficial Confidencial:</strong>
              ${escapeHtml(item.guide)}
            </div>
            <div class="question-grade-controls no-print" data-qkey="${item.key}">
              <span class="question-grade-label">Calificar pregunta:</span>
              <button type="button" class="btn-grade-opt grade-correct ${g === 1 ? 'active' : ''}" data-qkey="${item.key}" data-score="1">✅ Correcta (1.0)</button>
              <button type="button" class="btn-grade-opt grade-partial ${g === 0.5 ? 'active' : ''}" data-qkey="${item.key}" data-score="0.5">⚠️ Parcial (0.5)</button>
              <button type="button" class="btn-grade-opt grade-wrong ${g === 0 ? 'active' : ''}" data-qkey="${item.key}" data-score="0">❌ Incorrecta (0)</button>
              ${item.reason ? `<span class="auto-grade-tag">🤖 Sugerido: ${evalInfoScoreLabel(item)} · <em>${escapeHtml(item.reason)}</em></span>` : ''}
            </div>
          </div>
        `;
      });

      html += `</div>`;
    });

    DOM.modalResponsesContent.innerHTML = html;

    DOM.modalResponsesContent.querySelectorAll('.btn-grade-opt').forEach(btn => {
      btn.addEventListener('click', () => {
        const qKey = btn.getAttribute('data-qkey');
        const scoreVal = parseFloat(btn.getAttribute('data-score'));
        const parent = btn.closest('.question-grade-controls');
        const row = btn.closest('.response-item-row');
        const printTag = row ? row.querySelector('.print-grade-tag') : null;

        if (btn.classList.contains('active')) {
          btn.classList.remove('active');
          delete activeGrades[qKey];
          if (printTag) {
            printTag.className = 'print-grade-tag pending';
            printTag.textContent = 'Sin calificar (0 / 1.0)';
          }
        } else {
          parent.querySelectorAll('.btn-grade-opt').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          activeGrades[qKey] = scoreVal;
          if (printTag) {
            if (scoreVal === 1) {
              printTag.className = 'print-grade-tag correct';
              printTag.textContent = '✅ Correcta (1.0 / 1.0)';
            } else if (scoreVal === 0.5) {
              printTag.className = 'print-grade-tag partial';
              printTag.textContent = '⚠️ Parcial (0.5 / 1.0)';
            } else {
              printTag.className = 'print-grade-tag wrong';
              printTag.textContent = '❌ Incorrecta (0.0 / 1.0)';
            }
          }
        }

        updateModalGradingSummary(activeGrades);
      });
    });

    DOM.responsesModal._currentGrades = activeGrades;
    updateModalGradingSummary(activeGrades);
  } catch (err) {
    console.error('Error al consultar /api/grade:', err);
    DOM.modalResponsesContent.innerHTML = `
      <div class="text-center py-10 text-danger">
        <p><strong>Error de autenticación o comunicación segura:</strong> ${escapeHtml(err.message)}</p>
        <p class="text-xs text-muted mt-2">Asegúrese de haber iniciado sesión como administradora autorizada.</p>
      </div>
    `;
  }
}

function evalInfoScoreLabel(item) {
  const s = typeof item.suggestedScore === 'number' ? item.suggestedScore : item.grade;
  return typeof s === 'number' ? `${s} pts` : '0 pts';
}

async function autoGradeCurrentCandidate() {
  const cedula = AppState.currentGradingCedula;
  if (!cedula) return;
  await openResponsesModal(cedula, true);
  showToast(
    'Auto-Calificación Aplicada',
    'Las 38 preguntas fueron reevaluadas con el solucionario oficial 2026. Haga clic en "Guardar Calificación" para confirmar.',
    'success'
  );
}

function updateModalGradingSummary(gradesMap) {
  const keys = Object.keys(gradesMap || {});
  const totalPoints = keys.reduce((acc, k) => acc + (Number(gradesMap[k]) || 0), 0);
  const percentage = Math.round((totalPoints / TOTAL_QUESTIONS_COUNT) * 100);

  if (DOM.liveGradingScore) {
    if (keys.length === 0) {
      DOM.liveGradingScore.textContent = 'Sin calificar (0 / 38)';
    } else {
      DOM.liveGradingScore.textContent = `${percentage}% (${totalPoints} / ${TOTAL_QUESTIONS_COUNT} pts · ${keys.length} evaluadas)`;
    }
  }

  // Actualizar también la Ficha de Impresión Oficial (PDF)
  const printScoreVal = document.getElementById('printScoreValue');
  const printScoreStatus = document.getElementById('printScoreStatus');
  if (printScoreVal) {
    printScoreVal.textContent = `${percentage}% (${totalPoints} / ${TOTAL_QUESTIONS_COUNT} pts)`;
  }
  if (printScoreStatus) {
    if (percentage >= 75) {
      printScoreStatus.className = 'dossier-score-decision approved';
      printScoreStatus.textContent = '✅ APROBADO (Supera el umbral del 75%)';
    } else if (keys.length === TOTAL_QUESTIONS_COUNT) {
      printScoreStatus.className = 'dossier-score-decision rejected';
      printScoreStatus.textContent = '❌ NO APROBADO (Inferior al 75%)';
    } else {
      printScoreStatus.className = 'dossier-score-decision in-progress';
      printScoreStatus.textContent = `⚠️ EN EVALUACIÓN (${keys.length}/38 calif.)`;
    }
  }
}

async function saveCandidateGrading() {
  const cedula = AppState.currentGradingCedula;
  if (!cedula) return;

  const candidate = AppState.adminData.find(c => c.cedula === cedula);
  if (!candidate) return;

  const gradesMap = DOM.responsesModal._currentGrades || {};
  const keys = Object.keys(gradesMap);
  const totalPoints = keys.reduce((acc, k) => acc + (Number(gradesMap[k]) || 0), 0);
  const percentage = Math.round((totalPoints / TOTAL_QUESTIONS_COUNT) * 100);

  try {
    if (DOM.btnSaveGrading) {
      DOM.btnSaveGrading.disabled = true;
      DOM.btnSaveGrading.textContent = 'Guardando en servidor...';
    }

    const res = await DatabaseService.getOrSaveGrade(cedula, candidate.respuestas, gradesMap, true);
    if (res && res.calificacion) {
      candidate.respuestas = {
        ...(candidate.respuestas || {}),
        _calificacion: res.calificacion
      };
    }
    renderAdminDashboard();
    showToast('Calificación Guardada', `Se guardó el puntaje de ${percentage}% (${totalPoints}/38) para ${candidate.nombre}.`, 'success');
  } catch (err) {
    console.error('Error al guardar calificación segura:', err);
    showToast('Error', `No se pudo guardar la calificación: ${err.message}`, 'error');
  } finally {
    if (DOM.btnSaveGrading) {
      DOM.btnSaveGrading.disabled = false;
      DOM.btnSaveGrading.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
        <span>Guardar Calificación</span>
      `;
    }
  }
}

function openConfirmResetModal(cedula, name, mode = 'delete') {
  candidateToReset = { cedula, name, mode };
  DOM.resetTargetName.textContent = name;
  DOM.resetTargetCedula.textContent = cedula;

  if (mode === 'unlock') {
    if (DOM.confirmModalTitle) DOM.confirmModalTitle.textContent = '¿Desbloquear y Reiniciar Candidato?';
    if (DOM.confirmModalSubtitle) DOM.confirmModalSubtitle.textContent = 'Se restablecerá el registro actual para permitir que el candidato vuelva a presentar la evaluación desde cero.';
    if (DOM.btnConfirmReset) DOM.btnConfirmReset.textContent = 'Sí, Desbloquear y Reiniciar';
  } else {
    if (DOM.confirmModalTitle) DOM.confirmModalTitle.textContent = '¿Eliminar Registro de Candidato?';
    if (DOM.confirmModalSubtitle) DOM.confirmModalSubtitle.textContent = 'Esta acción eliminará permanentemente este registro de prueba de la base de datos de Recursos Humanos.';
    if (DOM.btnConfirmReset) DOM.btnConfirmReset.textContent = 'Sí, Eliminar Registro';
  }

  DOM.confirmResetModal.classList.remove('hidden');
}

async function executeCandidateReset() {
  if (!candidateToReset) return;

  const { cedula, name, mode } = candidateToReset;
  try {
    await DatabaseService.deleteCandidate(cedula);

    // Si coincide con la sesión actual, limpiar bloqueo de sessionStorage
    if (sessionStorage.getItem('LP_BLOCKED_CEDULA') === cedula) {
      sessionStorage.removeItem('LP_BLOCKED_CEDULA');
      sessionStorage.removeItem('LP_BLOCKED_REASON');
      sessionStorage.removeItem('LP_BLOCKED_NAME');
      sessionStorage.removeItem('LP_BLOCKED_TIMESTAMP');
    }
    sessionStorage.removeItem(`LP_EXAM_START_${cedula}`);

    if (mode === 'unlock') {
      showToast('Candidato Desbloqueado', `Se ha restablecido el registro de ${name} (${cedula}). Ya puede volver a ingresar.`, 'success');
    } else {
      showToast('Registro Eliminado', `Se eliminó correctamente el registro de ${name} (${cedula}).`, 'success');
    }

    DOM.confirmResetModal.classList.add('hidden');
    candidateToReset = null;
    loadAdminData();
  } catch (err) {
    console.error('Error al eliminar/resetear candidato:', err);
    showToast('Error', 'No fue posible eliminar el registro.', 'error');
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ==============================================================================
// 14. INICIALIZADOR GENERAL Y AUTENTICACIÓN ADMIN (PAOLA)
// ==============================================================================
let adminRefreshInterval = null;

function openAdminPanel() {
  console.log('🔑 Acceso concedido al Panel de Recursos Humanos para Paola.');
  hideAllViews();
  if (DOM.viewAdmin) {
    DOM.viewAdmin.classList.remove('hidden');
  }

  loadAdminData();

  if (!adminRefreshInterval) {
    adminRefreshInterval = setInterval(loadAdminData, 15000);
  }
}

function closeAdminPanel() {
  if (adminRefreshInterval) {
    clearInterval(adminRefreshInterval);
    adminRefreshInterval = null;
  }
  sessionStorage.removeItem('LP_ADMIN_AUTH');
  sessionStorage.removeItem('LP_ADMIN_TOKEN');

  // Limpiar parámetro de URL si existía (?admin=...)
  if (window.location.search.includes('admin=')) {
    const cleanUrl = window.location.origin + window.location.pathname;
    window.history.replaceState({}, document.title, cleanUrl);
  }

  hideAllViews();
  if (DOM.viewIdentification) {
    DOM.viewIdentification.classList.remove('hidden');
  }
  showToast('Sesión Cerrada', 'Ha salido del Panel de Recursos Humanos.', 'info');
}

function openAdminLoginDialog() {
  if (DOM.adminLoginError) DOM.adminLoginError.classList.add('hidden');
  if (DOM.adminUsernameInput) DOM.adminUsernameInput.value = '';
  if (DOM.adminPasswordInput) DOM.adminPasswordInput.value = '';
  if (DOM.adminLoginModal) {
    DOM.adminLoginModal.classList.remove('hidden');
    setTimeout(() => {
      if (DOM.adminUsernameInput) DOM.adminUsernameInput.focus();
    }, 150);
  }
}

function initAdminLoginModal() {
  if (DOM.btnOpenAdminLogin) {
    DOM.btnOpenAdminLogin.addEventListener('click', openAdminLoginDialog);
  }

  // Atajo de teclado discreto para Paola: Ctrl + Shift + A
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
      e.preventDefault();
      openAdminLoginDialog();
    }
  });

  const closeLogin = () => {
    if (DOM.adminLoginModal) DOM.adminLoginModal.classList.add('hidden');
    if (DOM.adminLoginError) DOM.adminLoginError.classList.add('hidden');
  };

  if (DOM.btnCloseAdminLogin) DOM.btnCloseAdminLogin.addEventListener('click', closeLogin);
  if (DOM.btnCancelAdminLogin) DOM.btnCancelAdminLogin.addEventListener('click', closeLogin);

  if (DOM.adminLoginForm) {
    DOM.adminLoginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const usr = DOM.adminUsernameInput ? DOM.adminUsernameInput.value.trim().toLowerCase() : '';
      const pwd = DOM.adminPasswordInput ? DOM.adminPasswordInput.value.trim() : '';

      if (!usr || !pwd) {
        if (DOM.adminLoginError) {
          const errSpan = DOM.adminLoginError.querySelector('span');
          if (errSpan) errSpan.textContent = 'Por favor ingrese su usuario y contraseña.';
          DOM.adminLoginError.classList.remove('hidden');
        }
        return;
      }

      const submitBtn = DOM.adminLoginForm.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Verificando...';
      }

      try {
        const res = await fetch('/api/admin-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: usr, password: pwd })
        });
        const data = await res.json().catch(() => ({}));

        if (res.ok && data.success && data.token) {
          sessionStorage.setItem('LP_ADMIN_AUTH', 'true');
          sessionStorage.setItem('LP_ADMIN_TOKEN', data.token);
          closeLogin();
          showToast('Bienvenida Paola', 'Acceso seguro al Panel de Recursos Humanos.', 'success');
          openAdminPanel();
        } else {
          if (DOM.adminLoginError) {
            const errSpan = DOM.adminLoginError.querySelector('span');
            if (errSpan) {
              errSpan.textContent = res.status === 404
                ? 'Servicio /api/admin-auth no disponible en servidor estático. Ejecute con Vercel Dev o en producción.'
                : (data.error || 'Credenciales inválidas. Acceso restringido.');
            }
            DOM.adminLoginError.classList.remove('hidden');
          }
          if (DOM.adminPasswordInput) {
            DOM.adminPasswordInput.focus();
            DOM.adminPasswordInput.select();
          }
        }
      } catch (err) {
        console.error('Error al autenticar administrador:', err);
        if (DOM.adminLoginError) {
          const errSpan = DOM.adminLoginError.querySelector('span');
          if (errSpan) errSpan.textContent = 'No fue posible conectar con el servidor de autenticación.';
          DOM.adminLoginError.classList.remove('hidden');
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Ingresar al Panel';
        }
      }
    });
  }

  if (DOM.btnAdminLogout) {
    DOM.btnAdminLogout.addEventListener('click', closeAdminPanel);
  }
}

async function authenticateAdminFromUrlParam(adminParam) {
  hideAllViews();
  if (DOM.viewIdentification) {
    DOM.viewIdentification.classList.remove('hidden');
  }

  if (adminParam === '1' || adminParam === 'true' || adminParam === 'login') {
    openAdminLoginDialog();
    return;
  }

  try {
    const res = await fetch('/api/admin-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'paola', password: adminParam })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success && data.token) {
      sessionStorage.setItem('LP_ADMIN_AUTH', 'true');
      sessionStorage.setItem('LP_ADMIN_TOKEN', data.token);
      showToast('Bienvenida Paola', 'Sesión administrativa verificada de forma segura.', 'success');
      openAdminPanel();
      return;
    }
  } catch (err) {
    console.warn('No se pudo validar acceso por parámetro URL:', err);
  }

  openAdminLoginDialog();
  showToast('Autenticación Requerida', 'Ingrese sus credenciales administrativas para acceder al panel.', 'warning');
}

function initApp() {
  // 1. Inicializar Supabase
  initSupabase();

  // 2. Inicializar listeners del panel de administración
  if (DOM.btnRefreshAdminTable) {
    DOM.btnRefreshAdminTable.addEventListener('click', loadAdminData);
  }

  if (DOM.adminSearchInput) {
    DOM.adminSearchInput.addEventListener('input', (e) => {
      AppState.adminSearchQuery = e.target.value.trim();
      renderAdminDashboard();
    });
  }

  if (DOM.filterPills) {
    DOM.filterPills.forEach(pill => {
      pill.addEventListener('click', () => {
        DOM.filterPills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        AppState.adminFilter = pill.getAttribute('data-filter');
        renderAdminDashboard();
      });
    });
  }

  // Modales de Admin
  const closeModalPlayer = () => {
    DOM.responsesModal.classList.add('hidden');
    if (DOM.modalRecordingPlayer) {
      DOM.modalRecordingPlayer.pause();
      DOM.modalRecordingPlayer.src = '';
    }
  };
  if (DOM.btnCloseResponsesModal) {
    DOM.btnCloseResponsesModal.addEventListener('click', closeModalPlayer);
  }
  if (DOM.btnDoneViewingResponses) {
    DOM.btnDoneViewingResponses.addEventListener('click', closeModalPlayer);
  }

  // Controles de velocidad del reproductor de auditoría (1x, 1.5x, 2x, 4x)
  document.querySelectorAll('.btn-speed').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.btn-speed').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const speed = parseFloat(btn.getAttribute('data-speed') || '1');
      if (DOM.modalRecordingPlayer) {
        DOM.modalRecordingPlayer.playbackRate = speed;
      }
    });
  });
  if (DOM.btnExportResponses) {
    DOM.btnExportResponses.addEventListener('click', () => {
      const printDateEl = document.getElementById('printGeneratedDate');
      if (printDateEl) {
        printDateEl.textContent = `Informe oficial emitido el ${new Date().toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short' })}`;
      }
      const rawName = DOM.modalCandidateNameTitle ? DOM.modalCandidateNameTitle.textContent.replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ ]/g, '').trim() : 'Candidato';
      const cleanName = rawName.replace(/\s+/g, '_');
      const prevTitle = document.title;
      document.title = `Ficha_Evaluacion_${cleanName}_LOZADA`;
      window.print();
      setTimeout(() => { document.title = prevTitle; }, 1000);
    });
  }
  if (DOM.btnAutoGradeCandidate) {
    DOM.btnAutoGradeCandidate.addEventListener('click', autoGradeCurrentCandidate);
  }
  if (DOM.btnToggleAnswerKey) {
    DOM.btnToggleAnswerKey.addEventListener('click', () => {
      AppState.showAnswerKeyInModal = !AppState.showAnswerKeyInModal;
      if (DOM.labelToggleAnswerKey) {
        DOM.labelToggleAnswerKey.textContent = AppState.showAnswerKeyInModal
          ? 'Ocultar Solucionario Guía'
          : 'Mostrar Solucionario Guía';
      }
      document.querySelectorAll('.answer-key-guide-box').forEach(box => {
        if (AppState.showAnswerKeyInModal) {
          box.classList.remove('hidden');
        } else {
          box.classList.add('hidden');
        }
      });
    });
  }
  if (DOM.btnSaveGrading) {
    DOM.btnSaveGrading.addEventListener('click', saveCandidateGrading);
  }

  // Botones de activar/silenciar audio en videos corporativos
  document.querySelectorAll('.btn-video-sound').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-video-target');
      const videoEl = document.getElementById(targetId);
      if (!videoEl) return;
      videoEl.muted = !videoEl.muted;
      const label = btn.querySelector('.sound-label');
      if (label) {
        label.textContent = videoEl.muted ? 'Activar Audio' : 'Silenciar Audio';
      }
    });
  });

  if (DOM.btnCancelReset) {
    DOM.btnCancelReset.addEventListener('click', () => {
      DOM.confirmResetModal.classList.add('hidden');
      candidateToReset = null;
    });
  }
  if (DOM.btnConfirmReset) {
    DOM.btnConfirmReset.addEventListener('click', executeCandidateReset);
  }

  initAdminLoginModal();

  // 3. Registrar SIEMPRE los listeners de candidato, examen y seguridad antes de enrutar vistas
  // (garantiza que al cerrar sesión del Panel Admin, el formulario de candidato funcione al 100%)
  initDateConstraints();

  if (DOM.candidateLoginForm) {
    DOM.candidateLoginForm.addEventListener('submit', handleCandidateLogin);
  }

  if (DOM.acceptSupervisionCheck) {
    DOM.acceptSupervisionCheck.addEventListener('change', (e) => {
      const box = document.getElementById('securityWarningBox');
      if (box) {
        if (e.target.checked) {
          box.classList.add('is-accepted');
          box.classList.remove('shake-attention');
        } else {
          box.classList.remove('is-accepted');
        }
      }
    });
  }

  // Bloqueo global de clic derecho en la plataforma (Antifraude)
  document.addEventListener('contextmenu', (e) => {
    if (AppState.isExamActive) return;
    if (sessionStorage.getItem('LP_ADMIN_AUTH') === 'true' && DOM.viewAdmin && !DOM.viewAdmin.classList.contains('hidden')) {
      return;
    }
    const targetTag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
    if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') {
      return;
    }
    e.preventDefault();
  });

  // Bloqueo de teclas de inspección de código para postulantes
  document.addEventListener('keydown', (e) => {
    if (AppState.isExamActive) return;
    if (sessionStorage.getItem('LP_ADMIN_AUTH') === 'true' && DOM.viewAdmin && !DOM.viewAdmin.classList.contains('hidden')) {
      return;
    }

    const isCtrlOrCmd = e.ctrlKey || e.metaKey;
    const key = (e.key || '').toUpperCase();

    // Atajo discreto de Paola (Ctrl + Shift + A) permitido
    if (e.ctrlKey && e.shiftKey && key === 'A') return;

    if (e.key === 'F12' || (isCtrlOrCmd && e.shiftKey && (key === 'I' || key === 'J' || key === 'C')) || (isCtrlOrCmd && key === 'U')) {
      e.preventDefault();
      showToast('Seguridad', 'Las herramientas de inspección de código están deshabilitadas en esta plataforma.', 'warning');
    }
  });

  if (DOM.candidateCedula) {
    DOM.candidateCedula.addEventListener('input', (e) => {
      e.target.value = sanitizeCedula(e.target.value);
    });
  }

  if (DOM.technicalExamForm) {
    DOM.technicalExamForm.addEventListener('input', () => {
      triggerAutosave();
      updateProgress();
    });
  }

  if (DOM.btnSubmitExam) {
    DOM.btnSubmitExam.addEventListener('click', () => handleSubmitExam(false));
  }

  setupExcelUploadHandlers();

  // 4. Enrutamiento inicial: verificar sesión administrativa o parámetro ?admin=...
  const urlParams = new URLSearchParams(window.location.search);
  const adminParam = urlParams.get('admin');
  if (adminParam !== null) {
    // Limpiar inmediatamente el parámetro sensible de la barra de direcciones
    const cleanUrl = window.location.origin + window.location.pathname;
    window.history.replaceState({}, document.title, cleanUrl);
  }

  const hasValidAdminSession = sessionStorage.getItem('LP_ADMIN_AUTH') === 'true'
    && Boolean(sessionStorage.getItem('LP_ADMIN_TOKEN'));

  if (hasValidAdminSession) {
    openAdminPanel();
    return;
  }

  if (adminParam) {
    authenticateAdminFromUrlParam(adminParam);
    return;
  }

  // 5. Vista Candidato: Comprobar bloqueo previo en sesión, verificando contra el servidor
  // por si Recursos Humanos (Paola) ya desbloqueó al candidato desde el Panel Administrativo.
  const blockedCedula = sessionStorage.getItem('LP_BLOCKED_CEDULA');
  if (blockedCedula) {
    renderBlockedView({
      nombre: sessionStorage.getItem('LP_BLOCKED_NAME'),
      cedula: blockedCedula,
      motivo_bloqueo: sessionStorage.getItem('LP_BLOCKED_REASON'),
      fecha: sessionStorage.getItem('LP_BLOCKED_TIMESTAMP')
    });

    DatabaseService.candidateAction('status', { cedula: blockedCedula }).then((serverStatus) => {
      if (serverStatus && !serverStatus._error && serverStatus.status !== 'BLOQUEADO') {
        sessionStorage.removeItem('LP_BLOCKED_CEDULA');
        sessionStorage.removeItem('LP_BLOCKED_REASON');
        sessionStorage.removeItem('LP_BLOCKED_NAME');
        sessionStorage.removeItem('LP_BLOCKED_TIMESTAMP');
        hideAllViews();
        if (DOM.viewIdentification) {
          DOM.viewIdentification.classList.remove('hidden');
        }
        showToast('Acceso Restablecido', 'Recursos Humanos ha habilitado nuevamente su ingreso a la prueba.', 'success');
      }
    }).catch(() => {});
    return;
  }

  // 6. Iniciar en Vista de Identificación
  hideAllViews();
  if (DOM.viewIdentification) {
    DOM.viewIdentification.classList.remove('hidden');
  }
}

// ==============================================================================
// 15. RESTRICCIONES LÓGICAS DE FECHA DE NACIMIENTO
// Evita fechas futuras y exige mayoría de edad (mínimo 18 años) en el selector nativo
// ==============================================================================
function initDateConstraints() {
  const birthInput = (DOM && DOM.candidateBirthDate) || document.getElementById('candidateBirthDate');
  if (birthInput) {
    const today = new Date();
    // Fecha máxima permitida: hoy menos 18 años (mayoría de edad estricta en Colombia)
    const maxDate = new Date(today.getFullYear() - 18, today.getMonth(), today.getDate());
    const yyyyMax = maxDate.getFullYear();
    const mmMax = String(maxDate.getMonth() + 1).padStart(2, '0');
    const ddMax = String(maxDate.getDate()).padStart(2, '0');
    birthInput.max = `${yyyyMax}-${mmMax}-${ddMax}`;

    // Fecha mínima permitida: hoy menos 95 años
    const minDate = new Date(today.getFullYear() - 95, today.getMonth(), today.getDate());
    const yyyyMin = minDate.getFullYear();
    const mmMin = String(minDate.getMonth() + 1).padStart(2, '0');
    const ddMin = String(minDate.getDate()).padStart(2, '0');
    birthInput.min = `${yyyyMin}-${mmMin}-${ddMin}`;
  }
}

// Iniciar al cargar el DOM
document.addEventListener('DOMContentLoaded', initApp);
