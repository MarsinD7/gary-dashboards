(() => {
  const get=id=>document.getElementById(id);
  get('day').textContent=new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long'}).format(new Date());
  get('book').innerHTML=scene(0,1,true);
  get('exhibit').src=ExhibitArt.get('observatory');
  get('account').onclick=Studio.account;
})();
