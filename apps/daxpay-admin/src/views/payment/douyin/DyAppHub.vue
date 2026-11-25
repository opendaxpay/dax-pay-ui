<script lang="ts" setup>
  import { computed, ref, watch } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { useOwnRouteQuery } from '@daxpay/ui-biz/hooks/useOwnRouteQuery';

  import MchAppPanel from './mch/DyMchAppPanel.vue';
  import DyPlatformAppPanel from './platform/DyPlatformAppPanel.vue';

  defineOptions({ name: 'DyAppHub' });

  /** 本 Hub 菜单路由(页签 key 恒等于 path: 菜单 query_sync=true 单页签) */
  const HUB_PATH = '/payment/douyin/app';

  const router = useRouter();

  // 本页签的路由参数: 仅本页签激活时有值(keep_alive 缓存态/切到别的页面时为 undefined, 防串页)
  const ownQuery = useOwnRouteQuery(HUB_PATH);

  type HubTab = 'merchant' | 'platform';

  /** 从 query 解析当前 Tab */
  function resolveTab(raw: unknown): HubTab {
    return raw === 'merchant' ? 'merchant' : 'platform';
  }

  /** 商户页签可透传 mchNo: 只做商户应用面板的筛选预填(选择器可改), 不锁定、不提示条 */
  const initialMchNo = computed(() => {
    const raw = ownQuery.value?.mchNo;
    return typeof raw === 'string' ? raw : Array.isArray(raw) ? (raw[0] ?? '') : '';
  });

  const activeTab = ref<HubTab>(resolveTab(ownQuery.value?.tab));

  /**
   * 同步 ?tab= 到路由
   *
   * 本菜单开启 query_sync(meta.fullPathKey=false), 页签 key 不含 query, 回写不会裂页签也不会重挂组件;
   * 切到非商户页签时清掉透传的 mchNo, 避免商户参数跨页签残留。
   */
  function syncTabQuery(tab: HubTab) {
    const current = ownQuery.value;
    // 本页签未激活时不回写(避免把别的页面的 query 抄进来)
    if (!current) {
      return;
    }
    const nextQuery: Record<string, any> = { ...current, tab };
    if (tab !== 'merchant') {
      delete nextQuery.mchNo;
    }
    // 已在目标页签且 mchNo 无需清理时不再导航, 避免重复 replace
    if (current.tab === tab && (tab === 'merchant' || !current.mchNo)) {
      return;
    }
    router.replace({ path: HUB_PATH, query: nextQuery });
  }

  function handleTabChange(key: number | string) {
    const tab = resolveTab(key);
    activeTab.value = tab;
    syncTabQuery(tab);
  }

  /**
   * 跟随本页 query(外部导航带 ?tab=/?mchNo= 时)
   *
   * 只响应本页 query: 缓存态为 undefined 直接跳过, 不被其他页面的 query 触发。
   */
  function followOwnQuery() {
    if (!ownQuery.value) {
      return;
    }
    const next = resolveTab(ownQuery.value.tab);
    if (next !== activeTab.value) {
      activeTab.value = next;
    }
    // 外部带入 ?mchNo= 时直开商户页签(回写 query 时 mchNo 保留, 面板据此预填筛选)
    if (initialMchNo.value && activeTab.value !== 'merchant') {
      handleTabChange('merchant');
    }
  }

  watch(ownQuery, followOwnQuery, { immediate: true });
</script>

<template>
  <div class="m-3">
    <a-card variant="borderless" class="rounded-xl shadow-sm">
      <!-- 仅用 Tabs 做顶栏；内容用 v-show 常驻，避免 pane 切换闪烁 -->
      <a-tabs
        class="dy-app-hub-tabs"
        :active-key="activeTab"
        :animated="{ inkBar: true, tabPane: false }"
        @change="handleTabChange"
      >
        <a-tab-pane key="platform" :tab="$t('payment.douyin.app.tabPlatform')" />
        <a-tab-pane key="merchant" :tab="$t('payment.douyin.app.tabMerchant')" />
      </a-tabs>

      <div v-show="activeTab === 'platform'">
        <DyPlatformAppPanel />
      </div>
      <div v-show="activeTab === 'merchant'">
        <MchAppPanel :initial-mch-no="initialMchNo" />
      </div>
    </a-card>
  </div>
</template>

<style scoped>
  /* 对齐收银台 Hub 范式: 页签上方留白收紧(antd 默认 body 上下 24px 叠加页签自身 padding 偏空), 左右维持 24px */
  .m-3 > .ant-card:first-child :deep(.ant-card-body) {
    padding: 10px 24px;
  }

  /* 隐藏空 pane 内容区，内容由下方 v-show 面板承载 */
  .dy-app-hub-tabs :deep(.ant-tabs-content-holder) {
    display: none;
  }
</style>
