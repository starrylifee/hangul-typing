/* 학생 화면과 교사 화면에 공통으로 쓰는 조작 요소. */
var UI = (function () {
  'use strict';
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const glyphs={
   arrow:'M4 12h16m-7-7 7 7-7 7',back:'M20 12H4m7 7-7-7 7-7',right:'m9 5 7 7-7 7',left:'m15 5-7 7 7 7',down:'m5 9 7 7 7-7',enter:'M20 5v10H4m5-5-5 5 5 5',close:'m6 6 12 12M6 18 18 6',check:'m4 12 5 5L20 6',circle:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 7-7',
   switch:'M4 7h16l-4-4m4 14H4l4 4',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
   place:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2M6 9h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M6 12h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M8 15h8',
   word:'M8 5V4q0-2 2-2h10q2 0 2 2v10q0 2-2 2h-1M4 8h10q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V10q0-2 2-2m2 4h4v6m2-6v6m0-3h1.5',
   short:'M4 5h16M4 10h10M4 15h16M4 20h12',long:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
   village:'m2 11 10-8 10 8M5 9v12h14V9M10 21v-7h4v7',report:'M3 3v18h18M8 16v-4m5 4V6m5 10V9',
   teacher:'M3 3h18v13H3zM12 16v5m-4 0h8m-9-9 4-4 3 2 3-4',
   games:'M8 7h8q4-1 5 5l1 5q0 5-5 1l-2-2H9l-2 2q-5 4-5-1l1-5q1-6 5-5ZM6 11.5h4m-2-2v4m7-2h.2m2.6-2h.2',
   eye:'M2 12Q12-3 22 12 12 27 2 12Zm7 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
   warn:'M12 3 1.8 21h20.4L12 3Zm0 6v5m0 3v.15',book:'M3 5h18v14H3zM8 9h8m-8 3h6m-6 3h4',
   loop:'M4 11a8 8 0 1 1 1 6M4 4v7h7',plus:'M5 12h14m-7-7v14',list:'M5 6h14M5 12h14M5 18h14',
   class:'M9 13a4 4 0 1 0 0-8 4 4 0 1 0 0 8m-7 7c0-7 14-7 14 0M16 5a4 4 0 0 1 0 8m2 2q4 .5 4 5',
   pin:'M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
   info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.2',
   restart:'M2 12a10 10 0 1 0 3-7M2 3v6h6',pause:'M8 6v12M16 6v12',mark:'M5 21V4m0 1q4-2 7 0t7 0v9q-4 2-7 0t-7 0'
  };
  function icon(key,n=22){return `<svg class="icon" aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[key]}"/></svg>`}
  const button=(action,text,cls='',attrs='')=>`<button type="button" data-do="${action}" class="${cls}" ${attrs}>${text}</button>`;
  const primary=(action,text,ico='arrow')=>button(action,`${text} ${icon(ico)}`,'primary','data-primary');
  const link=(action,text,ico='right')=>button(action,`${text} ${icon(ico,18)}`,'link');
  const soft=(action,text)=>button(action,text,'soft');
  const band=(val,max,color='blue')=>`<div class="track ${color}" aria-hidden="true"><i style="width:${Math.max(0,max?Math.min(100,val/max*100):0)}%"></i></div>`;


  function keyboard(lv,lit,small=false){
   const stage=DATA.getLevel(lv), lights=lit||stage.newKeys, all=new Set(lights.map(k=>k.toLowerCase()));
   const shifted=lights.filter(k=>/^[A-Z]$/.test(k));
   const side=(k,str,unit=1,on=false)=>`<span class="letterkey side ${on?'active':''}" style="--unit:${unit}" data-side="${k}">${str}</span>`;
   const leftShift=shifted.some(k=>HG.fingerOf(k)>=4),rightShift=shifted.some(k=>HG.fingerOf(k)<4);
   const punct=(k,s)=>side(k,s,1,lights.includes(k));
   const row=(str,i,before,after)=>`<div class="keyrow row${i}">${before}${Array.from(str,k=>{
     const upper=shifted.includes(k.toUpperCase()),label=upper?k.toUpperCase():k;
     const show=all.has(k),allowed=stage.keys[k];
     return `<span class="letterkey ${show?'active':allowed?'known':'faint'} ${k==='f'||k==='j'?'ridge':''}" data-k="${k}"><small>${k.toUpperCase()}</small><strong>${HG.KEYMAP[label]}</strong></span>`;
   }).join('')}${after}</div>`;
   const first=row('qwertyuiop',1,side('Tab','Tab'),punct('[','[')+punct(']',']'));
   const middle=row('asdfghjkl',2,side('Caps','Caps',1.25),punct(';',';')+punct("'",'’')+side('Enter','Enter',1.25,lights.includes('Enter')));
   const last=row('zxcvbnm',3,side('Ls','Shift',1.75,leftShift||lights.includes('?')),punct(',',',')+punct('.','.')+side('/','/ ?',1,lights.includes('/')||lights.includes('?'))+side('Rs','Shift',1.75,rightShift));
   return `<div class="keyboard ${small?'mini':''}" aria-hidden="true">${first}${middle}${last}<div class="keyrow bottomrow">
   <span class="letterkey space ${lights.includes(' ')?'active':''}">스페이스</span></div></div>`
  }
  function keyline(str){return `<div class="keyline">${Array.from(str,c=>c===' '?'<span class="sep"></span>':`<kbd>${esc(c)}</kbd>`).join('')}</div>`}

  function finger(k) {
    if (k === ' ') return '엄지로 스페이스';
    if (k === 'Enter') return 'Enter';
    if (k === '?') return '왼쪽 Shift + /';
    const f = HG.fingerOf(k);
    if (f < 0 || !HG.KEYMAP[k]) return '문장 부호 ' + k;
    return (/[A-Z]/.test(k) ? (f >= 4 ? '왼쪽' : '오른쪽') + ' Shift + ' : '') +
      HG.FINGER_NAME[f] + (f === 0 || f === 7 ? '손가락' : '');
  }

  // 대화상자에서는 브라우저의 초점 가두기와 복귀 동작을 쓴다.
  function popup(title, content, cls = '') {
    const dialog = document.getElementById('choices');
    dialog.className = 'renew-pop ' + cls;
    dialog.innerHTML = `<div class="pophead"><h2 id="choice-title">${esc(title)}</h2>
      ${button('dismiss', icon('close'), 'iconbtn', 'aria-label="닫기"')}</div>
      <div class="popbody">${content}</div>`;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('[autofocus], [data-default]')?.focus({ preventScroll: true });
    dialog.scrollTop = 0;
  }

  function metric(label, value) {
    return `<div class="metric"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
  }

  function iconSlots(container = document) {
    container.querySelectorAll('[data-icon]').forEach(el => {
      el.innerHTML = icon(el.dataset.icon, Number(el.dataset.size) || 22);
      el.setAttribute('aria-hidden', 'true');
    });
  }

  return { esc, icon, button, primary, link, soft, band, keyboard, keyline, finger, popup, metric, iconSlots };
})();
