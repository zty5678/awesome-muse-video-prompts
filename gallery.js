const $ = selector => document.querySelector(selector);
const detail = $('#detail');
const search = $('#search');
let zh = (sessionStorage.getItem('language') || navigator.language).startsWith('zh');
function bindLanguage(render) {
  $('#language').onclick = () => {
    zh = !zh;
    sessionStorage.setItem('language', zh ? 'zh' : 'en');
    render();
  };
  render();
}
const t = (en, cn) => zh ? cn : en;
const field = (item, key) => item[zh ? `${key}_zh` : key];
let category = '';

let twitterReady;
function embed(item) {
  const pane = $('.video-pane');
  const mount = document.createElement('div');
  pane.replaceChildren(mount);
  if (item.video) {
    const video = document.createElement('video');
    video.src = item.video;
    video.poster = item.poster;
    video.controls = true;
    video.playsInline = true;
    video.preload = 'metadata';
    mount.append(video);
    return;
  }
  const poster = document.createElement('a');
  poster.href = item.source;
  poster.target = '_blank';
  poster.rel = 'noopener';
  const image = new Image();
  image.src = item.poster;
  image.alt = t('Open original video', '查看原视频');
  poster.append(image);
  pane.prepend(poster);
  const status = item.source.match(/(?:x|twitter)\.com\/[^/]+\/status\/(\d+)/);
  if (!status) return;
  twitterReady ??= new Promise(resolve => {
    const script = document.createElement('script');
    script.src = 'https://platform.twitter.com/widgets.js';
    script.onload = () => window.twttr.ready(resolve);
    script.onerror = () => { twitterReady = null; };
    document.head.append(script);
  });
  twitterReady.then(async api => {
    if (!mount.isConnected) return;
    const post = await api.widgets.createTweet(status[1], mount, {
      theme: 'dark', conversation: 'none', dnt: true, lang: zh ? 'zh-cn' : 'en'
    });
    if (post) poster.remove();
  });
}

function bindViewer(items) {
  const galleryTitle = document.title;
  function syncViewer() {
    const id = new URLSearchParams(location.search).get('id');
    const index = items.findIndex(item => String(item.id) === id);
    const item = items[index];
    if (!item) {
      detail.close();
      $('.video-pane').replaceChildren();
      document.title = galleryTitle;
      if (id !== null) $('#count').textContent = t('Shot not found.', '未找到这个案例。');
      return;
    }
    const title = $('#viewer-title');
    title.textContent = field(item, 'title');
    document.title = `${title.textContent} | Muse Video Prompts`;
    $('.viewer-bar .eyebrow').textContent = `${field(item, 'category')} / ${index + 1} of ${items.length}`;
    $('#close').setAttribute('aria-label', t('Close', '关闭'));
    $('.prompt-head h3').textContent = t('Full prompt', '完整提示词');
    $('.prompt-text').textContent = item.prompt;
    $('.copy').textContent = t('Copy prompt', '复制提示词');
    $('.create-video').textContent = t('Create video on ImgStyler ↗', '前往 ImgStyler 制作视频 ↗');
    $('#credit').textContent = t('Original prompt, verbatim from the linked post.', '原帖提示词原文，逐字保留。');
    const onX = /(?:x|twitter)\.com\//.test(item.source);
    $('.dialog-links a').textContent = onX ? t('Open original post on X', '在 X 查看原帖') + ' ↗' : t('Open original source', '查看原始出处') + ' ↗';
    for (const [selector, offset, arrow] of [['#prev', -1, '←'], ['#next', 1, '→']]) {
      const other = items[(index + offset + items.length) % items.length];
      const link = $(selector);
      link.href = shotURL(other);
      link.textContent = offset < 0 ? `${arrow} ${field(other, 'title')}` : `${field(other, 'title')} ${arrow}`;
    }
    $('.dialog-links a').href = item.source;
    embed(item);
    if (!detail.open) detail.showModal();
    detail.scrollTop = 0;
    $('.prompt-text').scrollTop = 0;
  }

  const copy = $('.copy');
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText($('.prompt-text').textContent);
      copy.textContent = t('Copied', '已复制');
    } catch {
      window.getSelection().selectAllChildren($('.prompt-text'));
      copy.textContent = t('Copy selection manually', '请手动复制选中文本');
    }
  };
  document.addEventListener('click', event => {
    const link = event.target.closest('.card-button, .hero-frame, #prev, #next');
    if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    // One history entry per visit, even when browsing several shots.
    if (detail.open) history.replaceState(history.state, '', link.href);
    else history.pushState({ fromGallery: true }, '', link.href);
    syncViewer();
  });
  function dismiss() {
    if (history.state?.fromGallery) {
      history.back();
    } else {
      const url = new URL(location.href);
      url.searchParams.delete('id');
      history.replaceState(null, '', url);
      syncViewer();
    }
  }
  $('#close').onclick = dismiss;
  detail.oncancel = event => {
    event.preventDefault();
    dismiss();
  };
  detail.onclick = event => {
    if (event.target === detail) dismiss();
  };
  window.addEventListener('popstate', syncViewer);
  syncViewer();
}

function shotURL(item) {
  const url = new URL(location.href);
  url.searchParams.set('id', item.id);
  return url.href;
}

function card(item) {
  const article = document.createElement('article');
  article.className = 'card';
  article.innerHTML = `<a class="card-button"><span class="poster"><img loading="lazy" alt=""><span class="play" aria-hidden="true">▶</span></span><h2></h2></a><p class="card-meta"></p>`;
  article.querySelector('img').src = item.poster;
  article.querySelector('h2').textContent = field(item, 'title');
  const link = article.querySelector('a');
  link.href = shotURL(item);
  link.setAttribute('aria-haspopup', 'dialog');
  article.querySelector('p').textContent = `#${item.id} · ${field(item, 'category')}`;
  return article;
}

function init(items) {
  const grid = $('#grid');
  const rowHeight = parseFloat(getComputedStyle(grid).gridAutoRows);
  // Reserve enough grid rows as lazy posters load and titles rewrap.
  const masonry = new ResizeObserver(entries => {
    for (const { target, borderBoxSize } of entries) {
      target.style.gridRowEnd = `span ${Math.ceil(borderBoxSize[0].blockSize / rowHeight)}`;
    }
  });
  const feature = items.find(item => item.id === 346) || items[0];
  const categories = new Map(items.map(item => [item.category, item.category_zh]));
  function filter() {
    const term = search.value.trim().toLowerCase().replace(/^@/, '');
    const results = items.filter(item => (!category || item.category === category) &&
      [String(item.id), item.title, item.title_zh, item.creator, item.prompt, item.category, item.category_zh]
        .some(value => value.toLowerCase().includes(term)));
    masonry.disconnect();
    grid.replaceChildren(...results.map(card));
    for (const article of grid.children) masonry.observe(article, { box: 'border-box' });
    $('#count').textContent = results.length ? t(`${results.length} shots`, `${results.length} 个镜头`) :
      t('No matches. Try another search or category.', '没有匹配的镜头，请更换关键词或分类。');
  }
  function render() {
    document.documentElement.lang = zh ? 'zh-CN' : 'en';
    $('#language').textContent = t('中文', 'English');
    $('.eyebrow').textContent = t(`Muse Video / ${items.length} prompts`, `Muse Video / ${items.length} 组提示词`);
    $('h1').innerHTML = t('Direct the<br>motion.', '用文字<br>调度镜头');
    $('.hero-copy p:last-child').textContent = t(`Explore ${items.length} creator videos. Open a shot to watch the original post and copy the original prompt.`, `收录 ${items.length} 个视频案例。点击镜头即可观看视频、复制原帖提示词。`);
    $('.hero-frame').href = shotURL(feature);
    $('.hero-caption').textContent = `▶ ${field(feature, 'title')}`;
    $('.footer').textContent = t('Videos and prompts belong to their creators. Prompts are reproduced verbatim from the original posts.', '视频与提示词归原作者所有，提示词按原帖原文逐字保留。');
    search.placeholder = t('Search prompts or creators', '搜索提示词或作者');
    search.setAttribute('aria-label', search.placeholder);
    $('#filters').replaceChildren();
    for (const [key, label] of [['', '全部'], ...categories]) {
      const button = document.createElement('button');
      button.className = 'filter';
      button.textContent = t(key || 'All', label);
      button.setAttribute('aria-pressed', category === key);
      button.onclick = () => {
        $('#filters [aria-pressed=true]').setAttribute('aria-pressed', false);
        category = key;
        button.setAttribute('aria-pressed', true);
        filter();
      };
      $('#filters').append(button);
    }
    filter();
  }
  search.oninput = filter;
  bindLanguage(render);
  bindViewer(items);
}

fetch('cases.json?v=4').then(response => response.json()).then(init, () => {
  $('#count').textContent = t('Could not load the gallery. Reload this page.', '案例加载失败，请刷新页面。');
});
