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

function embed(item) {
  const mount = $('#player');
  const poster = $('#preview');
  poster.querySelector('img').src = item.poster;
  poster.href = item.source;
  const script = document.createElement('script');
  script.src = 'https://platform.twitter.com/widgets.js';
  script.onload = () => window.twttr.ready(async api => {
    const post = await api.widgets.createTweet(item.source.split('/').pop(), mount, {
      theme: 'dark', conversation: 'none', dnt: true, lang: zh ? 'zh-cn' : 'en'
    });
    if (post) poster.remove();
  });
  document.head.append(script);
}

function showDetail(items) {
  const id = new URLSearchParams(location.search).get('id');
  const index = items.findIndex(item => String(item.id) === id);
  const item = items[index];
  if (!item) {
    $('#count').textContent = t('Shot not found. Return to the gallery.', '未找到这个案例，请返回画廊。');
    return;
  }
  detail.hidden = false;
  const title = $('#viewer-title');
  function renderDetail() {
    document.documentElement.lang = zh ? 'zh-CN' : 'en';
    $('#language').textContent = t('中文', 'English');
    title.textContent = field(item, 'title');
    document.title = `${title.textContent} | Muse Video Prompts`;
    $('.eyebrow').textContent = `${field(item, 'category')} / ${index + 1} of ${items.length}`;
    $('#back').textContent = t('← All shots', '← 返回画廊');
    $('.prompt-head h2').textContent = t('Prompt exercise', '提示词练习');
    $('.copy').textContent = t('Copy both', '复制双语');
    $('.dialog-links a').textContent = `@${item.creator} · ${t('Open original on X', '在 X 查看原帖')} ↗`;
    $('.footer').textContent = t('Videos belong to their creators. Exercises are original suggestions, not verbatim prompts.', '视频归原作者所有。提示词练习为独立撰写的创作建议，不是原帖逐字转录。');
    for (const [selector, offset, arrow] of [['#prev', -1, '←'], ['#next', 1, '→']]) {
      const other = items[(index + offset + items.length) % items.length];
      const link = $(selector);
      link.href = shotURL(other);
      link.textContent = offset < 0 ? `${arrow} ${field(other, 'title')}` : `${field(other, 'title')} ${arrow}`;
    }
  }
  bindLanguage(renderDetail);
  const link = $('.dialog-links a');
  link.href = item.source;
  const text = `${item.title}\n${item.prompt_tip}\n\n${item.title_zh}\n${item.prompt_tip_zh}`;
  $('.prompt-text').textContent = text;
  const copy = $('.copy');
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = t('Copied', '已复制');
    } catch {
      window.getSelection().selectAllChildren($('.prompt-text'));
      copy.textContent = t('Copy selection manually', '请手动复制选中文本');
    }
  };
  embed(item);
}

const shotURL = item => `prompt.html?id=${item.id}`;

function card(item) {
  const article = document.createElement('article');
  article.className = 'card';
  article.innerHTML = `<a class="card-button"><span class="poster"><img loading="lazy" alt=""><span class="play" aria-hidden="true">▶</span></span><h2></h2></a><p class="card-meta"></p>`;
  article.querySelector('img').src = item.poster;
  article.querySelector('h2').textContent = field(item, 'title');
  article.querySelector('a').href = shotURL(item);
  article.querySelector('p').textContent = `@${item.creator} · ${field(item, 'category')}`;
  return article;
}

function init(items) {
  const feature = items.find(item => item.id === 346);
  const categories = new Map(items.map(item => [item.category, item.category_zh]));
  function filter() {
    const term = search.value.trim().toLowerCase().replace(/^@/, '');
    const results = items.filter(item => (!category || item.category === category) &&
      [item.title, item.title_zh, item.creator, item.prompt_tip, item.prompt_tip_zh, item.category, item.category_zh]
        .some(value => value.toLowerCase().includes(term)));
    $('#grid').replaceChildren(...results.map(card));
    $('#count').textContent = results.length ? t(`${results.length} shots`, `${results.length} 个镜头`) :
      t('No matches. Try another search or category.', '没有匹配的镜头，请更换关键词或分类。');
  }
  function render() {
    document.documentElement.lang = zh ? 'zh-CN' : 'en';
    $('#language').textContent = t('中文', 'English');
    $('.eyebrow').textContent = t('Muse Video / 30 shot studies', 'Muse Video / 30 个镜头练习');
    $('h1').innerHTML = t('Direct the<br>motion.', '用文字<br>调度镜头');
    $('.hero-copy p:last-child').textContent = t('Explore 30 creator videos. Open a shot to watch the original post and copy a bilingual prompting exercise.', '从 30 个案例中挑选镜头，观看创作者的 X 原帖，复制中英双语提示词练习。');
    $('.hero-caption').textContent = `▶ ${field(feature, 'title')}`;
    $('.footer').textContent = t('Videos belong to their creators. Exercises are original suggestions, not verbatim prompts.', '视频归原作者所有。提示词练习为独立撰写的创作建议，不是原帖逐字转录。');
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
}

fetch('cases.json').then(response => response.json()).then(detail ? showDetail : init, () => {
  $('#count').textContent = t('Could not load the gallery. Reload this page.', '案例加载失败，请刷新页面。');
});
