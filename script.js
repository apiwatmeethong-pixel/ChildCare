// ==============================================================================
// 🌐 CONFIG ZONE: ลิงก์เชื่อมต่อ API หลังบ้าน (Secure API Gateway)
// ==============================================================================
const API_GATEWAY_URL = 'https://script.google.com/macros/s/AKfycbwpNHvNRDynHARZGgNxbrhbktpA2sxR8i6PYpKjTOrAOhpnEGWyVTWu5--JPcC870cl/exec';

let AUTH_USER = null;
let API_AUTH = null; // 🔑 กุญแจความปลอดภัยสำหรับแนบส่งไปยืนยันตัวตนหลังบ้านทุกครั้ง
let MASTER_CHILDREN_DATA = [];
let FILTERED_DATA = [];
let PAGINATION_STATE = { currentPage: 1, rowsPerPage: 10 };
let CURRENT_SORT_COLUMN = -1;
let IS_SORT_ASC = true;
let MASTER_DSPM_GUIDELINES = [];

// 🚀 ฟังก์ชันหัวใจหลัก: ระบบเรียกรับส่งข้อมูลข้ามเครือข่ายไร้สาย (Fetch API Router)
async function callBackendAPI(actionName, payloadData = {}) {
  const requestBody = {
    action: actionName,
    payload: payloadData,
    auth: API_AUTH // แนบกุญแจยืนยันตัวตน อสม. ส่งไปตรวจสอบระดับ Server เสมอ
  };

  try {
    const response = await fetch(API_GATEWAY_URL, {
      method: 'POST',
      mode: 'cors', // ปลดล็อกความปลอดภัยข้ามระบบระหว่าง GitHub และ Google
      body: JSON.stringify(requestBody)
    });
    return await response.json();
  } catch (error) {
    console.error("API Error:", error);
    Swal.fire('การเชื่อมต่อขัดข้อง', 'ไม่สามารถติดต่อคลังข้อมูลหลักได้ โปรดเช็กสัญญาณอินเทอร์เน็ตครับ', 'error');
    showLoader(false);
    return { success: false, message: error.toString() };
  }
}

// ควบคุมทิศทางหน้า Single Page
function changeView(viewId) {
  document.querySelectorAll('.view-panel').forEach(panel => panel.classList.add('hidden'));
  document.getElementById('view-' + viewId).classList.remove('hidden');
  
  document.querySelectorAll('.sidebar-btn').forEach(btn => btn.classList.remove('active'));
  const activeMenu = document.getElementById('menu-' + viewId);
  if(activeMenu) activeMenu.classList.add('active');
  
  const titles = { 
    'dashboard': '📊 ระบบประมวลผลหน้าสรุปภาพรวมแดชบอร์ด', 
    'crud': '👥 ระบบจัดการและคุมทะเบียนประวัติเด็กรายชุมชน', 
    'tracking': '🩺 ฟอร์ม อสม. ลงพื้นที่เฝ้าระวังพฤติกรรมพัฒนาการ' 
  };
  document.getElementById('current-view-title').innerText = titles[viewId] || 'ระบบดูแลเด็ก';
  document.getElementById('sidebar').classList.remove('active-mobile');
  
  if(viewId === 'dashboard') loadDashboardData();
  if(viewId === 'crud') refreshChildTableData();
  if(viewId === 'tracking') initTrackingDropdown();
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('active-mobile');
}

function showLoader(visible) {
  document.getElementById('loader-overlay').style.display = visible ? 'flex' : 'none';
}

// โหลดข้อมูลเริ่มต้นเมื่อเปิดหน้ากระดานเว็บครั้งแรก
window.onload = async function() {
  document.getElementById('login-container').classList.remove('hidden');
  document.getElementById('main-app-container').classList.add('hidden');
  
  // โหลดคู่มือจากหลังบ้านมารอก่อนผ่าน API Gateway
  const guidelines = await callBackendAPI('getDspmGuidelines');
  if (guidelines && !guidelines.error) {
    MASTER_DSPM_GUIDELINES = guidelines;
  }

  // ผูกตัวดักจับเมื่อ อสม. สลับช่วงอายุ
  document.getElementById('track-round-select').addEventListener('change', updateDspmGuideText);
};

// ================= ภาคระบบความปลอดภัยและการตรวจสอบสิทธิ์ (AUTHENTICATION FLOW) =================
async function executeLogin(e) {
  e.preventDefault();
  showLoader(true);
  
  const user = document.getElementById('input-username').value;
  const pass = document.getElementById('input-password').value;
  
  const response = await callBackendAPI('checkLogin', { username: user, password: pass });
  showLoader(false);
  
  if (response.success) {
    AUTH_USER = response.user;
    API_AUTH = response.apiCredential; // 🔑 เก็บกุญแจส่วนตัวใช้ยืนยันสิทธิ์รอบงานถัดไป
    
    Swal.fire({ icon: 'success', title: 'ยืนยันตัวตนสำเร็จ', text: `ยินดีต้อนรับคุณ ${AUTH_USER.fullname}`, timer: 1500, showConfirmButton: false });
    
    document.getElementById('login-container').classList.add('hidden');
    document.getElementById('main-app-container').classList.remove('hidden');
    
    document.getElementById('user-role-badge').innerText = AUTH_USER.role === 'admin' ? 'ผู้ดูแลระบบ (Admin)' : 'อสม. / เจ้าหน้าที่พื้นที่';
    document.getElementById('header-user-fullname').innerText = AUTH_USER.fullname;
    document.getElementById('header-user-sub').innerText = AUTH_USER.role === 'admin' ? 'ทุกพิกัดชุมชน' : `รับผิดชอบ: ชุมชน ${AUTH_USER.community} หมู่ที่ ${AUTH_USER.moo}`;
    
    configureActionButtonsByRole();
    changeView('dashboard'); 
  } else {
    Swal.fire({ icon: 'error', title: 'ไม่สามารถรับสิทธิ์เข้าถึง', text: response.message });
  }
}

function executeLogout() {
  AUTH_USER = null;
  API_AUTH = null;
  MASTER_CHILDREN_DATA = [];
  FILTERED_DATA = [];
  
  document.getElementById('form-login').reset();
  document.getElementById('main-app-container').classList.add('hidden');
  document.getElementById('login-container').classList.remove('hidden');
  
  Swal.fire({ icon: 'info', title: 'ออกจากระบบสำเร็จ', text: 'ล้างเซสชันการเชื่อมต่อตามข้อบังคับ PDPA แล้ว', timer: 1500, showConfirmButton: false });
}

function configureActionButtonsByRole() {
  const container = document.getElementById('action-control-group');
  container.innerHTML = "";
  container.innerHTML += `<button onclick="openChildModal(false)" class="btn btn-sm btn-primary-pastel text-white rounded-xl"><i class="fa-solid fa-user-plus me-1"></i>เพิ่มข้อมูลเด็กใหม่</button>`;
  
  if (AUTH_USER && AUTH_USER.role === 'admin') {
    container.innerHTML += `
      <button onclick="triggerCsvFileInput()" class="btn btn-sm btn-secondary-pastel text-dark rounded-xl"><i class="fa-solid fa-file-import me-1"></i>นำเข้าไฟล์ CSV</button>
      <input type="file" id="hidden-csv-uploader" accept=".csv" onchange="executeCsvUpload(event)" style="display:none;">
    `;
  }
}

// ================= 📊 ภาคระบบวิเคราะห์สรุปสถิติ (DASHBOARD REAL-TIME) =================
async function loadDashboardData() {
  if(!AUTH_USER) return;
  
  const metrics = await callBackendAPI('getDashboardMetrics');
  if (!metrics || metrics.success === false) return;
  
  // อัปเดตข้อมูลตัวเลขลงบนแผ่นการ์ดพาสเทล
  document.getElementById('dash-card-total').innerText = (metrics.totalChildren || 0) + " คน";
  document.getElementById('dash-card-tracked').innerText = (metrics.totalTracked || 0) + " ครั้ง";
  document.getElementById('dash-card-delay').innerText = (metrics.suspectDelayCount || 0) + " เคส";
  document.getElementById('dash-card-normal').innerText = (metrics.normalGrowthCount || 0) + " คน";
  
  // ตารางชุมชน
  let commHtml = '<table class="table table-sm text-xs mb-0"><tbody>';
  if(metrics.communityStats) {
    for (let key in metrics.communityStats) {
      commHtml += `<tr><td>${key}</td><td class="text-end font-bold text-primary">${metrics.communityStats[key]} คน</td></tr>`;
    }
  }
  commHtml += '</tbody></table>';
  document.getElementById('dash-table-community').innerHTML = commHtml;

  // ตารางหมู่บ้าน
  let mooHtml = '<table class="table table-sm text-xs mb-0"><tbody>';
  if(metrics.villageStats) {
    for (let key in metrics.villageStats) {
      mooHtml += `<tr><td>หมู่ที่ ${key}</td><td class="text-end font-bold text-success">${metrics.villageStats[key]} คน</td></tr>`;
    }
  }
  mooHtml += '</tbody></table>';
  document.getElementById('dash-table-village').innerHTML = mooHtml;
  
  // ตารางทะเบียนสุขภาพบุคคลรายคนด้านล่าง
  let listData = metrics.childrenStatusList || [];
  
  const summaryRowsContainer = document.getElementById('dash-summary-table-rows');
  summaryRowsContainer.innerHTML = "";
  
  if(listData.length === 0) {
    summaryRowsContainer.innerHTML = `<tr><td colspan="7" class="text-center py-3 text-muted">ไม่พบข้อมูลทะเบียนเด็กในขอบเขตสิทธิ์นี้</td></tr>`;
    return;
  }
  
  listData.forEach(child => {
    let nutriBadge = '';
    if(child.nutrition === 'สมส่วน') nutriBadge = '<span class="badge bg-success text-white text-xxs">สมส่วน</span>';
    else if(child.nutrition === 'เริ่มอ้วน' || child.nutrition === 'อ้วน') nutriBadge = '<span class="badge bg-danger text-white text-xxs">'+child.nutrition+'</span>';
    else if(child.nutrition === 'ผอม') nutriBadge = '<span class="badge bg-warning text-dark text-xxs">ผอม</span>';
    else nutriBadge = '<span class="badge bg-secondary text-white text-xxs">ไม่มีข้อมูล</span>';
    
    let dspmBadge = '';
    if(child.dspm === 'สมวัย') dspmBadge = '<span class="badge bg-success text-white text-xxs"><i class="fa-solid fa-circle-check me-1"></i>สมวัย</span>';
    else if(child.dspm === 'สงสัยล่าช้า') dspmBadge = '<span class="badge bg-danger text-white text-xxs"><i class="fa-solid fa-circle-exclamation me-1"></i>สงสัยล่าช้า</span>';
    else dspmBadge = '<span class="badge bg-light text-muted text-xxs border">ยังไม่ได้ติดตาม</span>';
    
    summaryRowsContainer.innerHTML += `
      <tr>
        <td class="font-bold text-slate-600">${child.pid}</td>
        <td class="font-medium text-slate-800">${child.name}</td>
        <td><span class="text-xs text-muted">ม.${child.moo} - ${child.community}</span></td>
        <td class="text-xs text-slate-600">${child.weight} กก. / ${child.height} ซม.</td>
        <td>${nutriBadge}</td>
        <td>${dspmBadge}</td>
        <td class="text-xs text-slate-500">${child.assessor}</td>
      </tr>
    `;
  });
}

// ================= 👥 ภาคระบบตารางสารสนเทศและการคุมจัดการ CRUD =================
async function refreshChildTableData() {
  if(!AUTH_USER) return;
  showLoader(true);
  
  const data = await callBackendAPI('getAllChildren');
  showLoader(false);
  
  if (data && !data.error) {
    MASTER_CHILDREN_DATA = data;
    FILTERED_DATA = data; // ข้อมูลถูกกรองจากฝั่ง Server มั่นใจได้ร้อยเปอร์เซ็นต์
    PAGINATION_STATE.currentPage = 1;
    renderChildTable();
  }
}

function renderChildTable() {
  const rowsContainer = document.getElementById('child-table-rows');
  rowsContainer.innerHTML = "";
  
  if (FILTERED_DATA.length === 0) {
    rowsContainer.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-muted">ไม่พบข้อมูลรายชื่อเด็กในพิกัดฐานสิทธิ์นี้</td></tr>`;
    updatePaginationControls();
    return;
  }
  
  const startIndex = (PAGINATION_STATE.currentPage - 1) * PAGINATION_STATE.rowsPerPage;
  const endIndex = Math.min(startIndex + PAGINATION_STATE.rowsPerPage, FILTERED_DATA.length);
  const paginatedItems = FILTERED_DATA.slice(startIndex, endIndex);
  
  paginatedItems.forEach(child => {
    let actionButtons = `<button onclick="openChildModal(true, '${child.PID}')" class="btn btn-xxs btn-outline-primary rounded-lg me-1"><i class="fa-solid fa-user-pen"></i> แก้ไข</button>`;
    if (AUTH_USER && AUTH_USER.role === 'admin') {
      actionButtons += `<button onclick="executeDeleteChild('${child.PID}')" class="btn btn-xxs btn-outline-danger rounded-lg"><i class="fa-solid fa-user-minus"></i> ลบ</button>`;
    }
    
    rowsContainer.innerHTML += `
      <tr>
        <td class="font-bold text-slate-700">${child.PID}</td>
        <td>${child['ชื่อ-นามสกุล']} (${child['เพศ']})</td>
        <td><span class="text-xs text-muted">ม.${child['หมู่']} - ${child['ชุมชน']}</span></td>
        <td>${child['อายุ (เดือน)']}</td>
        <td><span class="badge ${child['น้ำหนักต่อส่วนสูง'] === 'สมส่วน' ? 'bg-success text-white':'bg-warning text-dark'} text-xxs">${child['น้ำหนักต่อส่วนสูง'] || 'ไม่มีข้อมูล'}</span></td>
        <td class="text-center">${actionButtons}</td>
      </tr>
    `;
  });
  
  document.getElementById('table-pagination-info').innerText = `แสดงรายการ ${startIndex + 1} ถึง ${endIndex} จากทั้งหมด ${FILTERED_DATA.length} คน`;
  updatePaginationControls();
}

function triggerRealtimeSearch() {
  const query = document.getElementById('table-search').value.toLowerCase().trim();
  
  if (query === "") {
    FILTERED_DATA = MASTER_CHILDREN_DATA;
  } else {
    FILTERED_DATA = MASTER_CHILDREN_DATA.filter(c => 
      c['ชื่อ-นามสกุล'].toLowerCase().includes(query) || 
      c['PID'].toString().includes(query) || 
      c['ชุมชน'].toLowerCase().includes(query)
    );
  }
  PAGINATION_STATE.currentPage = 1;
  renderChildTable();
}

function sortTable(columnIndex) {
  if (CURRENT_SORT_COLUMN === columnIndex) {
    IS_SORT_ASC = !IS_SORT_ASC;
  } else {
    CURRENT_SORT_COLUMN = columnIndex;
    IS_SORT_ASC = true;
  }
  
  const keys = ['PID', 'ชื่อ-นามสกุล', 'ชุมชน'];
  const key = keys[columnIndex];
  
  FILTERED_DATA.sort((a, b) => {
    let valA = a[key] ? a[key].toString() : '';
    let valB = b[key] ? b[key].toString() : '';
    return IS_SORT_ASC ? valA.localeCompare(valB, 'th') : valB.localeCompare(valA, 'th');
  });
  
  renderChildTable();
}

function updatePaginationControls() {
  const container = document.getElementById('pagination-nav-container');
  container.innerHTML = "";
  
  const totalPages = Math.ceil(FILTERED_DATA.length / PAGINATION_STATE.rowsPerPage);
  if (totalPages <= 1) return;
  
  for (let i = 1; i <= totalPages; i++) {
    let activeClass = i === PAGINATION_STATE.currentPage ? 'active' : '';
    container.innerHTML += `<li class="page-item ${activeClass}"><button class="page-link" onclick="goToPage(${i})">${i}</button></li>`;
  }
}

function goToPage(pageNumber) {
  PAGINATION_STATE.currentPage = pageNumber;
  renderChildTable();
}

function openChildModal(isEdit, pid = null) {
  const form = document.getElementById('form-upsert-child');
  form.reset();
  document.getElementById('input-pid').disabled = isEdit; 
  
  if (isEdit && pid) {
    document.getElementById('modal-title-action').innerText = "แก้ไขข้อมูลเด็กในความรับผิดชอบ";
    const target = MASTER_CHILDREN_DATA.find(c => c.PID.toString() === pid.toString());
    if (target) {
      document.getElementById('input-pid').value = target.PID;
      document.getElementById('input-name').value = target['ชื่อ-นามสกุล'];
      document.getElementById('input-gender').value = target['เพศ'];
      document.getElementById('input-age').value = target['อายุ (เดือน)'];
      document.getElementById('input-moo').value = target['หมู่'];
      document.getElementById('input-addr').value = target['บ้านเลขที่'];
      document.getElementById('input-community').value = target['ชุมชน'];
      document.getElementById('input-na').value = target['น้ำหนักต่ออายุ'] || '';
      document.getElementById('input-sa').value = target['ส่วนสูงต่ออายุ'] || '';
      document.getElementById('input-ns').value = target['น้ำหนักต่อส่วนสูง'] || '';
    }
    
    if (AUTH_USER && AUTH_USER.community) {
      document.getElementById('input-community').disabled = true;
      document.getElementById('input-moo').disabled = true;
      document.getElementById('input-community').classList.add('bg-light');
      document.getElementById('input-moo').classList.add('bg-light');
    } else {
      document.getElementById('input-community').disabled = false;
      document.getElementById('input-moo').disabled = false;
      document.getElementById('input-community').classList.remove('bg-light');
      document.getElementById('input-moo').classList.remove('bg-light');
    }
    
  } else {
    document.getElementById('modal-title-action').innerText = "เพิ่มรายชื่อเด็กใหม่รายคน";
    
    if (AUTH_USER && AUTH_USER.community) {
      document.getElementById('input-community').value = AUTH_USER.community;
      document.getElementById('input-moo').value = AUTH_USER.moo;
      document.getElementById('input-community').disabled = true;
      document.getElementById('input-moo').disabled = true;
      document.getElementById('input-community').classList.add('bg-light');
      document.getElementById('input-moo').classList.add('bg-light');
    } else {
      document.getElementById('input-community').value = '';
      document.getElementById('input-moo').value = '';
      document.getElementById('input-community').disabled = false;
      document.getElementById('input-moo').disabled = false;
      document.getElementById('input-community').classList.remove('bg-light');
      document.getElementById('input-moo').classList.remove('bg-light');
    }
  }
  
  const myModal = new bootstrap.Modal(document.getElementById('modal-child-form'));
  myModal.show();
}

async function executeSaveChild(e) {
  e.preventDefault();
  const form = document.getElementById('form-upsert-child');
  
  let childObj = {};
  const formData = new FormData(form);
  formData.forEach((value, key) => { childObj[key] = value; });
  
  childObj['PID'] = document.getElementById('input-pid').value;
  childObj['ชุมชน'] = document.getElementById('input-community').value;
  childObj['หมู่'] = document.getElementById('input-moo').value;
  
  if (!childObj['PID'] || childObj['PID'].length < 5) {
    Swal.fire('ข้อผิดพลาดการกรอก', 'กรุณาระบุเลขประจำตัวเด็กให้ถูกต้องและปลอดภัย', 'warning');
    return;
  }

  showLoader(true);
  const res = await callBackendAPI('upsertChildRecord', { childObj: childObj });
  showLoader(false);
  
  if (res.success) {
    Swal.fire('บันทึกข้อมูลเรียบร้อย', res.message, 'success');
    bootstrap.Modal.getInstance(document.getElementById('modal-child-form')).hide();
    refreshChildTableData();
  } else {
    Swal.fire('ปฏิเสธการบันทึก', res.message, 'error');
  }
}

function executeDeleteChild(pid) {
  Swal.fire({
    title: 'ต้องการลบข้อมูลจริงหรือไม่?',
    text: "การกระทำนี้จะลบประวัติของเด็กออกจากระบบสาธารณสุขอย่างถาวร!",
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#d33',
    cancelButtonColor: '#3085d6',
    confirmButtonText: 'ใช่, ฉันต้องการลบข้อมูล!',
    cancelButtonText: 'ยกเลิก'
  }).then(async (result) => {
    if (result.isConfirmed) {
      showLoader(true);
      const res = await callBackendAPI('deleteChildRecord', { pid: pid });
      showLoader(false);
      
      if(res.success) {
        Swal.fire('ลบข้อมูลสำเร็จ!', res.message, 'success');
        refreshChildTableData();
      } else {
        Swal.fire('ขัดข้องในระดับเซิร์ฟเวอร์', res.message, 'error');
      }
    }
  });
}

function triggerCsvFileInput() {
  document.getElementById('hidden-csv-uploader').click();
}

function executeCsvUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  
  showLoader(true);
  const reader = new FileReader();
  reader.onload = async function(evt) {
    const csvString = evt.target.result;
    const res = await callBackendAPI('importCSVData', { csvString: csvString });
    showLoader(false);
    document.getElementById('hidden-csv-uploader').value = ""; 
    
    if (res.success) {
      Swal.fire('นำเข้าข้อมูลสำเร็จแล้ว', res.message, 'success');
      refreshChildTableData();
    } else {
      Swal.fire('การนำเข้าขัดข้อง', res.message, 'error');
    }
  };
  reader.readAsText(file, 'UTF-8');
}

// ================= 🩺 ภาคระบบบันทึกการคัดกรองและการเฝ้าระวังพฤติกรรม (อสม. MODULE) =================
async function initTrackingDropdown() {
  if(!AUTH_USER) return;
  const select = document.getElementById('track-select-child');
  select.innerHTML = '<option value="">-- กำลังดึงรายชื่อเด็กแยกตามขอบเขตพื้นที่รับผิดชอบ... --</option>';
  
  const data = await callBackendAPI('getAllChildren');
  if (data && !data.error) {
    MASTER_CHILDREN_DATA = data; 
    
    select.innerHTML = `<option value="">-- กรุณาเลือกเด็กในการบันทึกติดตาม (${data.length} คน) --</option>`;
    data.forEach(c => {
      select.options.add(new Option(c['ชื่อ-นามสกุล'] + " (หมู่ " + c['หมู่'] + ")", c.PID));
    });
  }
}

function loadChildMetaForTracking() {
  const pid = document.getElementById('track-select-child').value;
  const metaCard = document.getElementById('track-meta-card');
  const logForm = document.getElementById('form-tracking-log');
  
  if (!pid) {
    metaCard.classList.add('hidden');
    logForm.classList.add('hidden');
    return;
  }
  
  const child = MASTER_CHILDREN_DATA.find(c => c.PID.toString() === pid.toString());
  if (child) {
    document.getElementById('tm-name').innerText = child['ชื่อ-นามสกุล'] + ` [อายุปัจจุบัน: ${child['อายุ (เดือน)']} เดือน]`;
    document.getElementById('tm-addr').innerText = `บ้านเลขที่ ${child['บ้านเลขที่']} ม.${child['หมู่']} ${child['ชุมชน']}`;
    document.getElementById('tm-w').innerText = child['น้ำหนัก (กก.)'] || '0';
    document.getElementById('tm-h').innerText = child['ส่วนสูง (ซม.)'] || '0';
    document.getElementById('tm-status').innerText = child['น้ำหนักต่อส่วนสูง'] || 'ไม่พบผลวิเคราะห์';
    
    const age = parseInt(child['อายุ (เดือน)']) || 0;
    const roundSelect = document.getElementById('track-round-select');
    if (age <= 9) roundSelect.value = "9 เดือน";
    else if (age <= 18) roundSelect.value = "18 เดือน";
    else if (age <= 30) roundSelect.value = "30 เดือน";
    else if (age <= 42) roundSelect.value = "42 เดือน";
    else roundSelect.value = "60 เดือน";

    metaCard.classList.remove('hidden');
    logForm.classList.remove('hidden');
    
    loadChildVaccineTimeline(pid);
    updateDspmGuideText();
  }
}

function toggleDspmSwitch(aspect, status) {
  document.getElementById('val-' + aspect + '-status').value = status;
  const btnPass = document.getElementById('sw-' + aspect + '-pass');
  const btnFail = document.getElementById('sw-' + aspect + '-fail');
  const txtNote = document.getElementById('val-' + aspect + '-note');
  
  if (status === 'ผ่าน') {
    btnPass.className = "btn btn-success text-xxs px-3";
    btnFail.className = "btn btn-outline-secondary text-xxs px-3";
    txtNote.classList.add('hidden');
    txtNote.required = false;
  } else {
    btnFail.className = "btn btn-danger text-xxs px-3";
    btnPass.className = "btn btn-outline-secondary text-xxs px-3";
    txtNote.classList.remove('hidden');
    txtNote.required = true;
    txtNote.focus();
  }
}

async function executeSaveTracking(e) {
  e.preventDefault();
  showLoader(true);
  
  const form = document.getElementById('form-tracking-log');
  let logObj = {};
  const formData = new FormData(form);
  formData.forEach((value, key) => { logObj[key] = value; });
  
  logObj['PID'] = document.getElementById('track-select-child').value;
  logObj['ชื่อ_อสม'] = AUTH_USER.fullname;
  
  const res = await callBackendAPI('saveTrackingLog', { logObj: logObj });
  showLoader(false);
  
  if (res.success) {
    Swal.fire('บันทึกความก้าวหน้าสำเร็จ', 'ข้อมูลประวัติการติดตามของ อสม. ได้รับการแสตมป์ลงระบบหลักเรียบร้อย', 'success');
    form.reset();
    ['GM', 'FM', 'RL', 'EL', 'PS'].forEach(aspect => toggleDspmSwitch(aspect, 'ผ่าน'));
    document.getElementById('track-select-child').value = "";
    document.getElementById('track-meta-card').classList.add('hidden');
    form.classList.add('hidden');
  } else {
    Swal.fire('เกิดข้อผิดพลาดคลังระบบ', res.message, 'error');
  }
}

// ================= 📤 ภาคระบบส่งออก รายงาน สถิติข้อมูลเชิงพิกัด =================
function exportData(type) {
  if (type === 'print') {
    window.print();
  } else if (type === 'excel') {
    let csvContent = "\uFEFFPID,ชื่อ-นามสกุล,เพศ,อายุ,หมู่,ชุมชน,ผลโภชนาการ\n";
    FILTERED_DATA.forEach(c => {
      csvContent += `"${c.PID}","${c['ชื่อ-นามสกุล']}","${c['เพศ']}","${c['อายุ (เดือน)']}","${c['หมู่']}","${c['ชุมชน']}","${c['น้ำหนักต่อส่วนสูง'] || ''}"\n`;
    });
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.setAttribute("download", `รายงานทะเบียนเด็ก_${new Date().toLocaleDateString('th-TH')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } else if (type === 'pdf') {
    Swal.fire('ระบบดาวน์โหลด PDF', 'แนะนำให้เลือกเครื่องมือพิมพ์ (Print) และกดเลือกส่งออกเป็นบันทึกไฟล์ "Save as PDF" ของระบบปฏิบัติการเพื่อจัดหน้าเอกสารที่พอดีที่สุด', 'info');
  }
}

// ================= 👁️ ฟังก์ชันสลับการมองเห็นรหัสผ่าน =================
function togglePasswordVisibility() {
  const passwordInput = document.getElementById('input-password');
  const eyeIcon = document.getElementById('eye-icon');
  const btnToggle = document.getElementById('btn-toggle-password');
  
  if (passwordInput.type === 'password') {
    passwordInput.type = 'text';
    eyeIcon.classList.remove('fa-eye');
    eyeIcon.classList.add('fa-eye-slash');
    btnToggle.classList.remove('text-muted');
    btnToggle.classList.add('text-primary'); 
  } else {
    passwordInput.type = 'password';
    eyeIcon.classList.remove('fa-eye-slash');
    eyeIcon.classList.add('fa-eye');
    btnToggle.classList.remove('text-primary');
    btnToggle.classList.add('text-muted');
  }
}

// ฟังก์ชันเปลี่ยนคำอธิบายคู่มือเกณฑ์ประเมินแบบเรียลไทม์ตามช่วงอายุเด็ก
function updateDspmGuideText() {
  const selectedRound = document.getElementById('track-round-select').value;
  if (!selectedRound || MASTER_DSPM_GUIDELINES.length === 0) return;

  const matchedGuide = MASTER_DSPM_GUIDELINES.find(g => g['รอบอายุ'].toString().trim() === selectedRound.trim());
  
  if (matchedGuide) {
    ['GM', 'FM', 'RL', 'EL', 'PS'].forEach(aspect => {
      const guideLabel = document.getElementById('guide-' + aspect);
      if (guideLabel) {
        guideLabel.innerText = matchedGuide[aspect] ? matchedGuide[aspect].toString() : 'ยังไม่มีข้อมูลข้อความเกณฑ์ประเมินในระบบคลังคู่มือ';
      }
    });
  }
}

// ================= 💉 ภาคระบบบริหารจัดการและติดตามประวัติวัคซีนรายบุคคล (VACCINE LOGIC) =================
async function loadChildVaccineTimeline(pid) {
  const container = document.getElementById('vaccine-timeline-container');
  container.innerHTML = '<p class="text-xxs text-muted text-center py-2">⏳ กำลังประมวลประวัติวัคซีนจากระบบทะเบียนหลัก...</p>';

  const historyList = await callBackendAPI('getVaccineHistoryByPID', { pid: pid });
  container.innerHTML = "";
  
  if (!historyList || historyList.length === 0) {
    container.innerHTML = '<p class="text-xxs text-warning text-center py-2"><i class="fa-solid fa-circle-info me-1"></i>เด็กคนนี้ยังไม่มีประวัติการบันทึกวัคซีนในฐานข้อมูล</p>';
    return;
  }

  historyList.sort((a,b) => new Date(b['วันที่ฉีด']) - new Date(a['วันที่ฉีด']));
  historyList.forEach(v => {
    let dateFormatted = v['วันที่ฉีด'] ? new Date(v['วันที่ฉีด']).toLocaleDateString('th-TH', {day:'numeric', month:'short', year:'2-digit'}) : '-';
    container.innerHTML += `
      <div class="p-2 rounded-xl bg-light border d-flex justify-content-between align-items-center bg-light-glass">
        <div class="d-flex align-items-center">
          <span class="badge bg-info text-white text-xxs me-2 px-2 py-1 rounded-pill"><i class="fa-solid fa-syringe me-1"></i>${v['ชื่อวัคซีน']}</span>
          <div>
            <p class="text-xs font-bold text-slate-700 mb-0">เกณฑ์ช่วงวัย: ${v['รอบอายุที่ควรได้รับ']}</p>
            <p class="text-xxs text-muted mb-0"><i class="fa-solid fa-location-dot me-1"></i>${v['สถานที่ฉีด'] || 'ไม่ระบุสถานที่'} | โดย: ${v['ผู้บันทึกข้อมูล'] || '-'}</p>
          </div>
        </div>
        <span class="text-xxs font-bold text-success bg-success/10 px-2 py-0.5 rounded-lg border border-success/20"><i class="fa-solid fa-check me-1"></i>${dateFormatted}</span>
      </div>
    `;
  });
}

function openAddVaccineModal() {
  const currentPid = document.getElementById('track-select-child').value;
  if(!currentPid) {
    Swal.fire('แจ้งเตือน', 'กรุณาเลือกรายชื่อเด็กที่ต้องการบันทึกวัคซีนก่อนครับ', 'warning');
    return;
  }
  document.getElementById('form-add-vaccine').reset();
  document.getElementById('v-input-date').value = new Date().toISOString().split('T')[0];
  
  const myModal = new bootstrap.Modal(document.getElementById('modal-vaccine-form'));
  myModal.show();
}

async function executeSaveVaccine(e) {
  e.preventDefault();
  const currentPid = document.getElementById('track-select-child').value;
  
  showLoader(true);
  
  let vaccineObj = {
    'PID': currentPid,
    'รอบอายุที่ควรได้รับ': document.getElementById('v-input-round').value,
    'ชื่อวัคซีน': document.getElementById('v-input-name').value,
    'วันที่ฉีด': document.getElementById('v-input-date').value,
    'สถานที่ฉีด': document.getElementById('v-input-place').value,
    'สถานะ': 'ฉีดแล้ว',
    'ผู้บันทึกข้อมูล': AUTH_USER.fullname
  };

  const res = await callBackendAPI('saveVaccineRecord', { vaccineObj: vaccineObj });
  showLoader(false);
  
  if (res.success) {
    Swal.fire('บันทึกสำเร็จ', 'อัปเดตประวัติการรับวัคซีนของเด็กเข้าสู่ระบบเรียบร้อยแล้ว', 'success');
    bootstrap.Modal.getInstance(document.getElementById('modal-vaccine-form')).hide();
    loadChildVaccineTimeline(currentPid);
  } else {
    Swal.fire('เกิดข้อผิดพลาดหลังบ้าน', res.message, 'error');
  }
}