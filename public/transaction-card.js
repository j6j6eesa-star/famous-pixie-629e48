function transactionIsCompany(record) {
  if (record.applicantKind === 'company') return true;
  if (record.applicantKind === 'individual') return false;
  const kind = String(record.entityType ?? '').trim();
  return kind ? kind !== 'فرد' : Boolean(record.entityName || record.commercialRegistration);
}
function transactionIssueDate(record) {
  const date = String(record.issueDate || record.approvedAt || '');
  const parts = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(date);
  return parts ? parts.slice(1).reverse().join('/') : date;
}
function renderTransactionCard(r,{esc,money,statusText}){
  const cell=(label,value)=>`<div class="transaction-field"><b>${esc(label)}</b><span>${esc(value == null || value === '' ? '—' : value)}</span></div>`;
  const section=(title,fields,amount='')=>`<section class="transaction-section"><h3><span>${esc(title)}</span></h3>${amount}<div class="transaction-grid">${fields.join('')}</div></section>`;
  const amount=r.approvedAmount != null && r.approvedAmount !== '' ? money(r.approvedAmount,r.currency) : '—';
  const company = transactionIsCompany(r);
  const applicant = company
    ? [cell('اسم الشركة',r.entityName),cell('نوع الشركة',r.entityType),cell('رقم السجل التجاري',r.commercialRegistration),cell('نوع النشاط التجاري',r.businessActivity),cell('الممثل النظامي',r.authorizedRepresentative),cell('عنوان المنشأة',r.entityAddress)]
    : [cell('اسم العميل',r.clientName),cell('رقم الهوية',r.idNumber),cell('الجوال',r.phone),cell('المدينة',r.city)];
  return `<div class="transaction-card">
    <div class="transaction-heading"><b>رقم المعاملة <bdi>${esc(r.id ?? '—')}</bdi></b><span>تاريخ الإصدار <bdi>${esc(transactionIssueDate(r) || '—')}</bdi></span></div>
    ${section(company ? '01 – بيانات الشركة' : '01 – بيانات العميل',applicant)}
    ${section('02 – بيانات الموافقة',[cell('رقم الصادر',r.id),cell('نوع الموافقة',r.approvalType),cell('مرحلة القرار',r.decisionStage),cell('الحالة',statusText(r.status))])}
    ${section('03 – القيمة المالية',[cell('نوع التمويل',r.serviceType),cell('المدة',r.approvedTerm)],`<div class="transaction-amount">${esc(amount)}</div>`)}
    ${section('04 – بيانات الصرف',[cell('مرجع الصرف',r.disbursementRef),cell('الحالة',r.disbursementStatus),cell('الموظف المختص',r.disbursementOfficer),cell('جهة الاعتماد',r.approvalAuthority)])}
  </div>`;
}
function renderFinancialStatement(record, {esc, money, statusText}) {
  const present = value => value != null && String(value).trim() !== '';
  const field = (label, value) => `<div class="statement-field"><dt>${esc(label)}</dt><dd dir="auto">${esc(present(value) ? value : 'غير مسجّل')}</dd></div>`;
  const fields = entries => entries.map(([label, value]) => field(label, value)).join('');
  const section = (title, entries) => `<section class="statement-section">
    <h3>${esc(title)}</h3><dl>${fields(entries)}</dl>
  </section>`;

  const company = transactionIsCompany(record);
  const applicant = company
    ? [
        ['اسم الشركة', record.entityName], ['نوع الشركة', record.entityType],
        ['رقم السجل التجاري', record.maskedCommercialRegistration], ['المدينة', record.city]
      ]
    : [
        ['اسم العميل', record.clientName], ['رقم الهوية', record.maskedIdentityNumber],
        ['الجوال', record.maskedPhone], ['المدينة', record.city]
      ];
  const outgoing = record.outgoingNumber || record.id;
  const amount = present(record.approvedAmount) && Number.isFinite(Number(record.approvedAmount))
    ? money(record.approvedAmount, 'ريال سعودي') : '';
  const term = String(record.approvedTerm ?? '').trim();
  const termWithUnit = /^\d+$/.test(term)
    ? (present(record.approvedTermUnit) ? `${term} ${record.approvedTermUnit}` : '')
    : term;
  const disbursement = [
    ['مرجع الصرف', record.disbursementRef], ['حالة الصرف', record.disbursementStatus],
    ['جهة الاعتماد', record.approvalAuthority]
  ];
  if (present(record.publicDisbursementOfficer)) {
    disbursement.push(['الموظف المختص', record.publicDisbursementOfficer]);
  }

  return `<article class="financial-statement" aria-labelledby="statement-title">
    <div class="statement-heading">
      <h2 id="statement-title">بيان تفاصيل المعاملة المالية</h2>
      <dl class="statement-meta">${fields([
        ['رقم المعاملة', record.id || outgoing],
        ['تاريخ الإصدار', transactionIssueDate({issueDate: record.issueDate})]
      ])}</dl>
    </div>
    ${section(company ? 'بيانات الشركة' : 'بيانات العميل', applicant)}
    ${section('بيانات الموافقة', [
      ['رقم الصادر', outgoing], ['رقم الموافقة', record.approvalNo],
      ['نوع الموافقة', record.approvalType], ['مرحلة القرار', record.decisionStage],
      ['حالة الموافقة', record.approvalStatus || statusText(record.status)]
    ])}
    ${section('القيمة المالية', [
      ['المبلغ المعتمد', amount], ['نوع التمويل', record.financingType || record.serviceType],
      ['المدة', termWithUnit]
    ])}
    ${section('بيانات الصرف', disbursement)}
  </article>`;
}
