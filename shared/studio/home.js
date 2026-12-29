(() => {
  const get=id=>document.getElementById(id);
  get('day').textContent=new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long'}).format(new Date());
  get('exhibit').src=ExhibitArt.get('observatory');
  get('account').onclick=Studio.account;
})();
