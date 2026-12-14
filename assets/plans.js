(() => {
  'use strict';
  if (!document.body.classList.contains('plans-page')) return;
  const tabs = [...document.querySelectorAll('[data-plan-tab]')];
  const panels = [...document.querySelectorAll('.plans-panel')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const motionAllowed = () => !reduced.matches && !document.body.classList.contains('motion-paused');
  const list = document.querySelector('.plans-tabs');
  const desktop = matchMedia('(min-width:901px)');
  const ease = 'cubic-bezier(.22,1,.36,1)';
  function reveal(elements, direction, delay = 0) {
    elements.forEach((el,i) => {
      el.getAnimations().filter(a=>a.id==='plan-reveal').forEach(a=>a.cancel());
      el.animate([
        {opacity:0,transform:'translate('+direction*20+'px,14px)'},
        {opacity:1,transform:'none'}
      ],{id:'plan-reveal',duration:490,delay:delay+i*55,easing:ease,fill:'backwards'});
    });
  }
  list.setAttribute('role', 'tablist');
  const hashPanel = panels.findIndex(panel => '#'+panel.id === location.hash);
  let active = hashPanel >= 0 ? hashPanel : 0;
  function select(index, animate = true) {
    if (animate && active===index) return;
    const direction = Math.sign(index-active);
    const scrollPosition = window.scrollY;
    active = index;
    list.style.setProperty('--tab',index);
    tabs.forEach((tab,i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      tab.classList.toggle('is-active', i === index);
      panels[i].hidden = i !== index;
    });
    if (animate) window.scrollTo({top:scrollPosition,behavior:'instant'});
    if (desktop.matches && motionAllowed() && panels[index].animate) {
      const cards = [...panels[index].querySelectorAll('.pricing-card')];
      if (direction<0) cards.reverse();
      reveal([panels[index].querySelector('.plans-category-heading'),...cards,panels[index].querySelector('.pricing-note')],direction,animate?0:280);
    } else if (animate && motionAllowed()) {
      panels[index].animate([{opacity:0, transform:'translateY(8px)'},{opacity:1, transform:'translateY(0)'}], {duration:240,easing:'ease-out'});
    }
  }
  tabs.forEach((tab,i) => {
    tab.setAttribute('role','tab');
    tab.setAttribute('aria-controls',panels[i].id);
    panels[i].setAttribute('role','tabpanel');
    panels[i].setAttribute('aria-labelledby',tab.id);
    panels[i].tabIndex = 0;
    tab.addEventListener('click',event => { event.preventDefault(); select(i); });
    tab.addEventListener('keydown',event => {
      const next = event.key === 'ArrowRight' ? (active+1)%tabs.length : event.key === 'ArrowLeft' ? (active+tabs.length-1)%tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length-1 : null;
      if (next != null) { event.preventDefault(); select(next); tabs[next].focus({preventScroll:true}); }
      if (event.key === ' ') { event.preventDefault(); select(i); }
    });
  });
  select(active, false);
  document.body.classList.add('plans-enhanced');
  if (desktop.matches && motionAllowed() && window.IntersectionObserver && list.animate) {
    const observer = new IntersectionObserver(entries=>{
      if (!entries[0].isIntersecting) return;
      observer.disconnect();
      if (desktop.matches && motionAllowed()) reveal([...document.querySelectorAll('.plans-conditions-heading,.plans-condition')],0);
    });
    observer.observe(document.querySelector('.plans-conditions'));
  }
  const mobile = matchMedia('(max-width:700px)');
  if (mobile.matches && motionAllowed() && window.IntersectionObserver) {
    const enter = new IntersectionObserver(entries=>{
      let delay = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        enter.unobserve(entry.target);
        if (!mobile.matches || !motionAllowed()) continue;
        entry.target.style.setProperty('--delay',delay+'ms');
        entry.target.classList.add('condition-enter');
        entry.target.addEventListener('animationend',()=>entry.target.classList.remove('condition-enter'),{once:true});
        delay += 65;
      }
    },{rootMargin:'0px 0px -16px'});
    document.querySelectorAll('.plans-conditions-heading,.plans-condition').forEach(el=>enter.observe(el));
  }
  document.querySelectorAll('.plans-condition').forEach(details => {
    const summary = details.querySelector('summary');
    const answer = details.querySelector('.condition-answer');
    let timer;
    let expanded = false;
    summary.setAttribute('aria-expanded','false');
    summary.addEventListener('click',event => {
      event.preventDefault();
      clearTimeout(timer);
      expanded = !expanded;
      summary.setAttribute('aria-expanded',String(expanded));
      if (expanded) {
        details.open = true;
        // Establish the collapsed size before transitioning to the content's natural height.
        void answer.offsetHeight;
        details.classList.add('is-expanded');
      } else {
        details.classList.remove('is-expanded');
        const closeDelay = mobile.matches ? 410 : desktop.matches ? 390 : 260;
        timer = setTimeout(() => { if (!expanded) details.open = false; },motionAllowed()?closeDelay:0);
      }
    });
  });
})();
