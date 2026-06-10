// ============================================================
//  modal.js — 底部弹出 Modal
// ============================================================

export function showModal(html) {
  const overlay = document.getElementById('modalOverlay');
  const body = document.getElementById('modalBody');
  if (!overlay || !body) return;
  body.innerHTML = html;
  overlay.classList.add('show');
}

export function closeModal() {
  const overlay = document.getElementById('modalOverlay');
  if (!overlay) return;
  overlay.classList.remove('show');
}

// 点击遮罩关闭
export function initModal() {
  const overlay = document.getElementById('modalOverlay');
  if (!overlay) return;
  overlay.addEventListener('click', function (e) {
    if (e.target === overlay) closeModal();
  });
}
