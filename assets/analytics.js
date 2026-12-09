// Existing Google Ads consent-mode configuration, kept outside inline HTML.
window.dataLayer = window.dataLayer || [];
window.gtag = function () { window.dataLayer.push(arguments); };
window.gtag('consent', 'default', {
  analytics_storage: 'denied', ad_storage: 'denied',
  ad_user_data: 'denied', ad_personalization: 'denied'
});
window.gtag('js', new Date());
try {
  if (localStorage.getItem('takecut_cookie_consent_v2') === 'accepted') {
    window.gtag('consent', 'update', {analytics_storage:'granted',ad_storage:'granted',ad_user_data:'granted',ad_personalization:'granted'});
  }
} catch (_) {}
window.gtag('config', 'AW-17039172373');
// Anonymous idempotency token only. No form answers or enhanced conversions.
(() => {
  const sent = new Set();
  window.takecutLeadConversion = (result, token) => {
    try {
      if(result?.saved !== true || !/^[0-9a-f-]{36}$/i.test(token) || sent.has(token))return false;
      if(localStorage.getItem('takecut_cookie_consent_v2') !== 'accepted')return false;
      const key='takecut_ads_lead_'+token;
      if(sessionStorage.getItem(key))return false;
      window.gtag('event','conversion',{
        send_to:'AW-17039172373/Vt2JCM3DmsgdEJXG9Lw_',
        value:1.0,currency:'BRL',transaction_id:token
      });
      sent.add(token);
      try {sessionStorage.setItem(key,'sent');} catch (_) {}
      return true;
    } catch (_) {return false;}
  };
})();
