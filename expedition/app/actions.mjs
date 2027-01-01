import {frontierDemos} from './frontiers.mjs';
// Each path uses a pair of hands-on actions. Progress belongs to the journey, never to the reward ledger.
export const demos={
 station:['拖一拖小黄鸭，跟着黄绳，穿过发光的圆圈。','小黄鸭穿过了圆圈！'],
 castle:['点亮缺口的彩色玻璃，让小矿车开过去。','玻璃桥亮起来了！'],
 mars:['按住小车往前开，沿着星星去探险。','火星车开到了目的地。'],
 ship:['把电线接到一样颜色的圆孔里，让飞船亮起来。','飞船亮起来了！'],
 ocean:['带着海龟游过泡泡，去找海底的宝箱。','宝箱就在这里。'],
 ...frontierDemos
};
export const coach='点一下发光的地方，也可以请我来帮忙。';
