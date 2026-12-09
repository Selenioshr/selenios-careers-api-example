// The site's own texts (rule 11). Vacancies, forms and consents come already
// translated from the API; only this page's chrome and error messages live
// here. A language without its own texts falls back to English.

const STRINGS = {
  es: {
    siteTitle: 'Trabaja con nosotros',
    navJobs: 'Vacantes',
    navMatch: 'Encuentra tu vacante',
    languageLabel: 'Idioma',
    footer: 'Ejemplo de integración con la API pública de Selenios.',
    debugTitle: 'Llamadas a la API de Selenios',
    debugNote: 'Solo con DEBUG=true. La API key nunca llega al navegador.',

    homeTitle: 'Vacantes abiertas',
    homeLede: 'Conoce las posiciones disponibles y postúlate en pocos minutos.',
    matchCtaTitle: 'Encuentra las vacantes para tu perfil',
    matchCtaText: 'Sube tu CV y te sugerimos las posiciones que mejor coinciden con tu experiencia.',
    matchCtaButton: 'Subir mi CV',
    searchPlaceholder: 'Buscar por puesto o ubicación',
    noSearchResults: 'Ninguna vacante coincide con tu búsqueda.',
    noJobs: 'No hay vacantes abiertas en este momento.',
    jobsLoadError: 'No pudimos cargar las vacantes. Intenta nuevamente en unos minutos.',
    viewJob: 'Ver vacante',
    viewAllJobs: 'Ver todas las vacantes',
    matchPercent: '{percent}% de coincidencia',
    inLanguage: 'En {language}',

    matchTitle: 'Encuentra las vacantes para tu perfil',
    matchLede: 'Sube tu CV y analizaremos tu experiencia para sugerirte las posiciones abiertas que mejor coinciden. No se crea ninguna postulación hasta que decidas postularte.',
    dropTitle: 'Arrastra tu CV aquí o haz clic para elegirlo',
    dropFormats: 'PDF, Word, texto o una foto nítida.',
    matchButton: 'Buscar vacantes',
    matchHint: 'Elige un archivo para continuar.',
    uploadingCv: 'Subiendo tu CV…',
    analyzing: 'Analizando tu experiencia. Puede tardar hasta 30 segundos ({seconds} s).',
    matchesTitle: 'Vacantes sugeridas para tu perfil',
    matchesNote: 'Ordenadas de mayor a menor coincidencia. Al postularte, usaremos el CV que acabas de subir.',
    noMatchesTitle: 'No encontramos vacantes que coincidan lo suficiente con tu perfil',
    noMatchesText: 'Puede haber otras posiciones de tu interés entre todas las vacantes abiertas.',

    loadingJob: 'Cargando la vacante…',
    backToJobs: '← Todas las vacantes',
    requirements: 'Requisitos',
    benefits: 'Beneficios',
    aboutCompany: 'Sobre la empresa',
    publishedOn: 'Publicada el {date}',
    apply: 'Postularme',
    cvReusedShort: 'Usaremos el CV que subiste: {file}.',
    notTranslated: 'Esta vacante todavía no está traducida al {requested}. La mostramos en {served}.',
    alsoIn: 'También disponible en:',

    loadingForm: 'Cargando el formulario…',
    backToJob: '← Volver a la vacante',
    applyTitle: 'Postúlate a {title}',
    applyFallbackTitle: 'esta vacante',
    requiredNote: 'Los campos marcados con * son obligatorios.',
    formLanguageNote: 'Esta vacante recibe postulaciones en: {languages}. Te mostramos el formulario en {language}.',
    selectOption: 'Selecciona una opción',
    yes: 'Sí',
    no: 'No',
    phonePlaceholder: '+54 9 11 1234 5678',
    locationPlaceholder: 'Barrio y ciudad',
    salaryHelp: 'Monto en {currency}, {period}.',
    fileHelp: 'Formatos: {formats}. Hasta {mb} MB.',
    cvReused: 'Usaremos el CV que subiste: {file}. Si prefieres otro archivo, elígelo aquí.',
    privacyLink: 'Ver la política de privacidad',
    submit: 'Enviar postulación',
    sending: 'Enviando tu postulación…',
    fieldRequired: 'Completa este campo.',
    requireOneOf: 'Completa al menos uno de estos campos: {fields}.',
    or: ' o ',
    consentRequired: 'Para postularte, acepta la política de privacidad.',
    checkField: 'Revisa este dato.',
    uploadAgain: 'Sube el archivo nuevamente.',

    thanksTitle: 'Recibimos tu postulación',
    thanksUpdatedTitle: 'Actualizamos tu postulación',
    thanksText: 'Te enviamos un correo de confirmación. El equipo de selección revisará tu perfil y te contactará si avanzas en el proceso.',
    moreJobs: 'Ver más vacantes',

    modality: { 'on-site': 'Presencial', remote: 'Remoto', hybrid: 'Híbrido' },
    period: { hour: 'por hora', day: 'por día', week: 'por semana', month: 'por mes', year: 'por año' },
    errors: {
      UPLOAD_INVALID: 'No pudimos leer el archivo. Sube tu CV en PDF o Word con texto seleccionable, o una foto nítida.',
      FILE_TOO_LARGE: 'El archivo supera el tamaño permitido. Sube un archivo más liviano.',
      SERVICE_UNAVAILABLE: 'No pudimos analizar tu CV en este momento. Intenta nuevamente en unos minutos o explora todas las vacantes.',
      RATE_LIMITED: 'Estamos recibiendo muchas solicitudes. Intenta nuevamente en unos minutos.',
      VALIDATION_FAILED: 'Revisa los campos marcados.',
      CONSENT_REQUIRED: 'Para postularte, acepta la política de privacidad.',
      CONSENT_TEXT_CHANGED: 'La política de privacidad se actualizó. Léela y acéptala nuevamente para continuar.',
      ALREADY_APPLIED: 'Ya tienes una postulación en curso para esta vacante.',
      IDENTITY_CONFLICT: 'El email y el perfil de LinkedIn corresponden a personas distintas. Revisa ambos datos.',
      JOB_CLOSED: 'Esta vacante ya no recibe postulaciones.',
      NOT_FOUND: 'Esta vacante ya no está publicada.',
      TIMEOUT: 'La solicitud tardó demasiado. Verifica tu conexión e intenta nuevamente.',
      DEFAULT: 'No pudimos completar la solicitud. Verifica tu conexión e intenta nuevamente.',
    },
  },

  en: {
    siteTitle: 'Work with us',
    navJobs: 'Jobs',
    navMatch: 'Find your job',
    languageLabel: 'Language',
    footer: 'Example integration with the Selenios public API.',
    debugTitle: 'Selenios API calls',
    debugNote: 'Only with DEBUG=true. The API key never reaches the browser.',

    homeTitle: 'Open positions',
    homeLede: 'Explore the open positions and apply in a few minutes.',
    matchCtaTitle: 'Find the jobs that fit your profile',
    matchCtaText: 'Upload your CV and we will suggest the positions that best match your experience.',
    matchCtaButton: 'Upload my CV',
    searchPlaceholder: 'Search by title or location',
    noSearchResults: 'No job matches your search.',
    noJobs: 'There are no open positions right now.',
    jobsLoadError: 'We could not load the jobs. Try again in a few minutes.',
    viewJob: 'View job',
    viewAllJobs: 'View all jobs',
    matchPercent: '{percent}% match',
    inLanguage: 'In {language}',

    matchTitle: 'Find the jobs that fit your profile',
    matchLede: 'Upload your CV and we will analyze your experience to suggest the open positions that fit best. No application is created until you decide to apply.',
    dropTitle: 'Drag your CV here or click to choose it',
    dropFormats: 'PDF, Word, text or a clear photo.',
    matchButton: 'Find jobs',
    matchHint: 'Choose a file to continue.',
    uploadingCv: 'Uploading your CV…',
    analyzing: 'Analyzing your experience. This can take up to 30 seconds ({seconds} s).',
    matchesTitle: 'Jobs suggested for your profile',
    matchesNote: 'Best match first. When you apply, we will use the CV you just uploaded.',
    noMatchesTitle: 'We did not find jobs that match your profile closely enough',
    noMatchesText: 'Other open positions may still interest you.',

    loadingJob: 'Loading the job…',
    backToJobs: '← All jobs',
    requirements: 'Requirements',
    benefits: 'Benefits',
    aboutCompany: 'About the company',
    publishedOn: 'Published on {date}',
    apply: 'Apply',
    cvReusedShort: 'We will use the CV you uploaded: {file}.',
    notTranslated: 'This job is not translated into {requested} yet. It is shown in {served}.',
    alsoIn: 'Also available in:',

    loadingForm: 'Loading the form…',
    backToJob: '← Back to the job',
    applyTitle: 'Apply to {title}',
    applyFallbackTitle: 'this job',
    requiredNote: 'Fields marked with * are required.',
    formLanguageNote: 'This job takes applications in: {languages}. The form is shown in {language}.',
    selectOption: 'Select an option',
    yes: 'Yes',
    no: 'No',
    phonePlaceholder: '+1 555 123 4567',
    locationPlaceholder: 'Neighborhood and city',
    salaryHelp: 'Amount in {currency}, {period}.',
    fileHelp: 'Formats: {formats}. Up to {mb} MB.',
    cvReused: 'We will use the CV you uploaded: {file}. To use another file, choose it here.',
    privacyLink: 'Read the privacy policy',
    submit: 'Send application',
    sending: 'Sending your application…',
    fieldRequired: 'Complete this field.',
    requireOneOf: 'Complete at least one of these fields: {fields}.',
    or: ' or ',
    consentRequired: 'To apply, accept the privacy policy.',
    checkField: 'Check this information.',
    uploadAgain: 'Upload the file again.',

    thanksTitle: 'We received your application',
    thanksUpdatedTitle: 'We updated your application',
    thanksText: 'We sent you a confirmation email. The hiring team will review your profile and contact you if you move forward.',
    moreJobs: 'View more jobs',

    modality: { 'on-site': 'On-site', remote: 'Remote', hybrid: 'Hybrid' },
    period: { hour: 'per hour', day: 'per day', week: 'per week', month: 'per month', year: 'per year' },
    errors: {
      UPLOAD_INVALID: 'We could not read the file. Upload your CV as a PDF or Word file with selectable text, or a clear photo.',
      FILE_TOO_LARGE: 'The file is larger than allowed. Upload a smaller file.',
      SERVICE_UNAVAILABLE: 'We could not analyze your CV right now. Try again in a few minutes or explore all jobs.',
      RATE_LIMITED: 'We are receiving many requests. Try again in a few minutes.',
      VALIDATION_FAILED: 'Check the highlighted fields.',
      CONSENT_REQUIRED: 'To apply, accept the privacy policy.',
      CONSENT_TEXT_CHANGED: 'The privacy policy was updated. Read it and accept it again to continue.',
      ALREADY_APPLIED: 'You already have an application in progress for this job.',
      IDENTITY_CONFLICT: 'The email and the LinkedIn profile belong to different people. Check both.',
      JOB_CLOSED: 'This job no longer takes applications.',
      NOT_FOUND: 'This job is no longer published.',
      TIMEOUT: 'The request took too long. Check your connection and try again.',
      DEFAULT: 'We could not complete the request. Check your connection and try again.',
    },
  },

  pt: {
    siteTitle: 'Trabalhe conosco',
    navJobs: 'Vagas',
    navMatch: 'Encontre sua vaga',
    languageLabel: 'Idioma',
    footer: 'Exemplo de integração com a API pública da Selenios.',
    debugTitle: 'Chamadas à API da Selenios',
    debugNote: 'Somente com DEBUG=true. A API key nunca chega ao navegador.',

    homeTitle: 'Vagas abertas',
    homeLede: 'Conheça as posições disponíveis e candidate-se em poucos minutos.',
    matchCtaTitle: 'Encontre as vagas para o seu perfil',
    matchCtaText: 'Envie seu currículo e sugerimos as posições que mais combinam com a sua experiência.',
    matchCtaButton: 'Enviar meu currículo',
    searchPlaceholder: 'Buscar por cargo ou local',
    noSearchResults: 'Nenhuma vaga corresponde à sua busca.',
    noJobs: 'Não há vagas abertas no momento.',
    jobsLoadError: 'Não foi possível carregar as vagas. Tente novamente em alguns minutos.',
    viewJob: 'Ver vaga',
    viewAllJobs: 'Ver todas as vagas',
    matchPercent: '{percent}% de compatibilidade',
    inLanguage: 'Em {language}',

    matchTitle: 'Encontre as vagas para o seu perfil',
    matchLede: 'Envie seu currículo e analisaremos sua experiência para sugerir as vagas abertas mais compatíveis. Nenhuma candidatura é criada até você decidir se candidatar.',
    dropTitle: 'Arraste seu currículo aqui ou clique para escolher',
    dropFormats: 'PDF, Word, texto ou uma foto nítida.',
    matchButton: 'Buscar vagas',
    matchHint: 'Escolha um arquivo para continuar.',
    uploadingCv: 'Enviando seu currículo…',
    analyzing: 'Analisando sua experiência. Pode levar até 30 segundos ({seconds} s).',
    matchesTitle: 'Vagas sugeridas para o seu perfil',
    matchesNote: 'Da maior para a menor compatibilidade. Ao se candidatar, usaremos o currículo que você acabou de enviar.',
    noMatchesTitle: 'Não encontramos vagas suficientemente compatíveis com o seu perfil',
    noMatchesText: 'Outras vagas abertas ainda podem ser do seu interesse.',

    loadingJob: 'Carregando a vaga…',
    backToJobs: '← Todas as vagas',
    requirements: 'Requisitos',
    benefits: 'Benefícios',
    aboutCompany: 'Sobre a empresa',
    publishedOn: 'Publicada em {date}',
    apply: 'Candidatar-me',
    cvReusedShort: 'Usaremos o currículo que você enviou: {file}.',
    notTranslated: 'Esta vaga ainda não foi traduzida para {requested}. Ela é exibida em {served}.',
    alsoIn: 'Também disponível em:',

    loadingForm: 'Carregando o formulário…',
    backToJob: '← Voltar para a vaga',
    applyTitle: 'Candidate-se a {title}',
    applyFallbackTitle: 'esta vaga',
    requiredNote: 'Os campos marcados com * são obrigatórios.',
    formLanguageNote: 'Esta vaga recebe candidaturas em: {languages}. O formulário é exibido em {language}.',
    selectOption: 'Selecione uma opção',
    yes: 'Sim',
    no: 'Não',
    phonePlaceholder: '+55 11 91234 5678',
    locationPlaceholder: 'Bairro e cidade',
    salaryHelp: 'Valor em {currency}, {period}.',
    fileHelp: 'Formatos: {formats}. Até {mb} MB.',
    cvReused: 'Usaremos o currículo que você enviou: {file}. Se preferir outro arquivo, escolha aqui.',
    privacyLink: 'Ler a política de privacidade',
    submit: 'Enviar candidatura',
    sending: 'Enviando sua candidatura…',
    fieldRequired: 'Preencha este campo.',
    requireOneOf: 'Preencha pelo menos um destes campos: {fields}.',
    or: ' ou ',
    consentRequired: 'Para se candidatar, aceite a política de privacidade.',
    checkField: 'Revise esta informação.',
    uploadAgain: 'Envie o arquivo novamente.',

    thanksTitle: 'Recebemos sua candidatura',
    thanksUpdatedTitle: 'Atualizamos sua candidatura',
    thanksText: 'Enviamos um e-mail de confirmação. A equipe de seleção vai analisar seu perfil e entrará em contato se você avançar no processo.',
    moreJobs: 'Ver mais vagas',

    modality: { 'on-site': 'Presencial', remote: 'Remoto', hybrid: 'Híbrido' },
    period: { hour: 'por hora', day: 'por dia', week: 'por semana', month: 'por mês', year: 'por ano' },
    errors: {
      UPLOAD_INVALID: 'Não foi possível ler o arquivo. Envie seu currículo em PDF ou Word com texto selecionável, ou uma foto nítida.',
      FILE_TOO_LARGE: 'O arquivo excede o tamanho permitido. Envie um arquivo menor.',
      SERVICE_UNAVAILABLE: 'Não foi possível analisar seu currículo agora. Tente novamente em alguns minutos ou veja todas as vagas.',
      RATE_LIMITED: 'Estamos recebendo muitas solicitações. Tente novamente em alguns minutos.',
      VALIDATION_FAILED: 'Revise os campos destacados.',
      CONSENT_REQUIRED: 'Para se candidatar, aceite a política de privacidade.',
      CONSENT_TEXT_CHANGED: 'A política de privacidade foi atualizada. Leia e aceite novamente para continuar.',
      ALREADY_APPLIED: 'Você já tem uma candidatura em andamento para esta vaga.',
      IDENTITY_CONFLICT: 'O e-mail e o perfil do LinkedIn pertencem a pessoas diferentes. Revise os dois.',
      JOB_CLOSED: 'Esta vaga não recebe mais candidaturas.',
      NOT_FOUND: 'Esta vaga não está mais publicada.',
      TIMEOUT: 'A solicitação demorou demais. Verifique sua conexão e tente novamente.',
      DEFAULT: 'Não foi possível concluir a solicitação. Verifique sua conexão e tente novamente.',
    },
  },
};

const FALLBACK = 'en';
const RTL = new Set(['ar', 'he', 'fa', 'ur']);

/** The language whose texts the page uses: its own, else English. */
export const uiLanguageFor = (language) => (STRINGS[language] ? language : FALLBACK);

export const isRtl = (language) => RTL.has(language);

/** Translates `key` (dots for nested keys) and fills `{placeholders}`. */
export function translate(language, key, vars = {}) {
  const lookup = (lang) => key.split('.').reduce((node, part) => node?.[part], STRINGS[lang]);
  const text = lookup(uiLanguageFor(language)) ?? lookup(FALLBACK) ?? key;
  return typeof text === 'string' ? text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? '')) : text;
}

/** A language's name in the page's language ("inglés", "English"…). */
export function languageName(code, inLanguage) {
  try {
    return new Intl.DisplayNames([inLanguage], { type: 'language' }).of(code) || code;
  } catch {
    return code;
  }
}

/** A language's own name, capitalized, for the language picker ("Español", "עברית"…). */
export function nativeLanguageName(code) {
  const name = languageName(code, code);
  return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
}

/** Picks the first of the visitor's browser languages the site offers. */
export function preferredLanguage(offered) {
  for (const tag of navigator.languages || [navigator.language]) {
    const base = String(tag).toLowerCase().split('-')[0];
    if (offered.includes(base)) return base;
  }
  return offered[0];
}
