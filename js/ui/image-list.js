// ============================================================
//  image-list.js — 横向滚动缩略图列表
// ============================================================

import store from '../state.js';
import { fileToDataUrl, compressImage } from '../image-utils.js';

let nextImageId = Date.now();

// 快捷日志
function _log(tag, msg) {
  if (window._log) window._log(tag, msg);
}

export function initImageList() {
  _log('MODULE', 'initImageList 开始');

  // 注册处理函数（供 HTML 内联桥接 _fileBridge 调用）
  window._processSelectedFiles = function (files) {
    _log('MODULE', '_processSelectedFiles 被调用, ' + files.length + ' 个文件');
    handleFiles(files);
  };

  // 处理积压文件（WebView 重建场景）
  if (window._pendingFiles && window._pendingFiles.length) {
    _log('MODULE', '发现 ' + window._pendingFiles.length + ' 组积压文件');
    var pending = window._pendingFiles;
    window._pendingFiles = [];
    pending.forEach(function (files) {
      handleFiles(files);
    });
  }

  // 注意：文件选择统一由 index.html 中的 _fileBridge 桥接处理
  // 不要在此处注册 addEventListener，否则会双重触发导致竞态

  // 初始渲染
  renderImageList();
  store.subscribe('images', function () { renderImageList(); });
  store.subscribe('currentImageIndex', function () { renderImageList(); });

  _log('MODULE', 'initImageList 完成, images=' + (store.get('images')||[]).length);
}

async function handleFiles(files) {
  console.log('handleFiles called with ' + (files ? files.length : 0) + ' files');
  try {
    if (!files || !files.length) {
      _log('PROCESS', 'handleFiles: 无文件，返回');
      return;
    }
    _log('PROCESS', 'handleFiles: 开始处理 ' + files.length + ' 个文件');

    var images = store.get('images') || [];
    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      _log('PROCESS', '处理文件 ' + (i+1) + '/' + files.length + ': ' + file.name + ' (' + file.size + ' bytes)');
      try {
        var dataUrl = await fileToDataUrl(file);
        _log('PROCESS', 'fileToDataUrl 完成, 长度=' + dataUrl.length);
        var compressed = await compressImage(dataUrl);
        _log('PROCESS', 'compressImage 完成, 长度=' + compressed.length);
        images.push({
          id: nextImageId++,
          name: file.name,
          dataUrl: compressed,
          size: compressed.length,
          addedAt: Date.now(),
        });
        _log('PROCESS', '文件 ' + file.name + ' 处理成功');
      } catch (e) {
        _log('ERROR', '文件处理异常: ' + file.name + ' - ' + (e.message || e));
        console.error('process file error:', e);
      }
    }
    _log('PROCESS', '所有文件处理完成, 共 ' + images.length + ' 张图片');
    store.set('images', images);
    if (images.length > 0 && store.get('currentImageIndex') < 0) {
      store.set('currentImageIndex', 0);
      _log('PROCESS', '设置 currentImageIndex=0');
    }
  } catch (e) {
    _log('ERROR', 'handleFiles整体异常: ' + (e.message || e));
    console.error('handleFiles fatal error:', e);
  }
}

export function renderImageList() {
  var container = document.getElementById('thumbStrip');
  if (!container) { console.warn('renderImageList: thumbStrip not found'); return; }

  var images = store.get('images') || [];
  var currentIndex = store.get('currentImageIndex');

  var html = '';

  // "+" 添加按钮 — 用 div 替代原生 input，保持样式一致
  html += '<div class="thumb-item thumb-add" onclick="document.getElementById(\'thumbFileInput\').click()">+</div>';

  // 缩略图
  images.forEach(function (img, idx) {
    var activeClass = idx === currentIndex ? ' active' : '';
    var safeImg = img.dataUrl || '';
    html += '<div class="thumb-item' + activeClass + '" onclick="window._selectImage(' + idx + ')" title="' + escapeHtml(img.name) + '">' +
      '<img src="' + safeImg + '" alt="' + escapeHtml(img.name) + '" loading="lazy">' +
      '<span class="thumb-remove" onclick="event.stopPropagation();window._removeImage(' + idx + ')">×</span></div>';
  });

  container.innerHTML = html;

  // 自动滚动到选中项
  setTimeout(function () {
    var activeEl = container.querySelector('.thumb-item.active');
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, 100);
}

export function selectImage(index) {
  var images = store.get('images') || [];
  if (index >= 0 && index < images.length) {
    store.set('currentImageIndex', index);
  }
}

export function removeImage(index) {
  var images = store.get('images') || [];
  if (index < 0 || index >= images.length) return;
  images.splice(index, 1);
  store.set('images', images);

  var currentIdx = store.get('currentImageIndex');
  if (images.length === 0) {
    store.set('currentImageIndex', -1);
  } else if (currentIdx >= images.length) {
    store.set('currentImageIndex', images.length - 1);
  }
}

function escapeHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// 挂载全局函数
window._selectImage = selectImage;
window._removeImage = removeImage;
