<script lang="ts" setup>
  import { computed, ref, watch } from 'vue';
  import { useRoute } from 'vue-router';

  import { useTabs } from '@vben/hooks';
  import { $t } from '@vben/locales';

  import { AllocAutoConfigCard } from '@daxpay/ui-biz/components/alloc-auto-config-card';
  import { AppSelect } from '@daxpay/ui-biz/components/app-select';
  import { useOwnRouteQuery } from '@daxpay/ui-biz/hooks/useOwnRouteQuery';

  import { allocAutoConfigAdapter } from '#/api/payment/global/alloc-auto-rule/alloc-auto-rule.api';
  import { appOptionLoader } from '#/api/payment/merchant/mch-app-info.api';
  import { PermCodes } from '#/constants/perm-codes';
  import { usePermission } from '#/hooks/usePermission';

  defineOptions({ name: 'AllocAutoList' });

  /**
   * 自动分账(商户端)
   *
   * 商户端为自动分账配置的唯一写入口: 顶部选择支付应用, 主体为共享组件 AllocAutoConfigCard;
   * 写操作按 trade:alloc:manage 显隐——仅持 view 码的角色(如内置 merchant_user)降级为只读态,
   * 避免按钮可见但接口 403。应用号是页面唯一上下文, 真相源为本页签 URL query.appId
   * (可带参进入, 刷新/收藏保持); 页内切换应用走 navigateInCurrentTab 替换当前页签(不开新页签)。
   * 页面主标题与菜单一致, 文案见词条 payment.allocAuto.title(菜单侧 i18n_key 同名)。
   */
  const route = useRoute();
  const { navigateInCurrentTab } = useTabs();
  // 本页签的路由参数: 仅本页签激活时有值(缓存态为 undefined, 防把别的页面的 query 抄进来)
  const routeQuery = useOwnRouteQuery();
  const { hasPermission } = usePermission();

  // 无分账管理权限时降级为只读(规则查看与执行记录仍保留)
  const readonly = computed(() => !hasPermission(PermCodes.Trade.Alloc.MANAGE));

  // 当前应用号(URL query 的镜像; 切页签/带参进入时以 query 为准)
  const appId = ref<string>();

  watch(
    routeQuery,
    (query) => {
      if (!query) {
        return;
      }
      const value = typeof query.appId === 'string' && query.appId ? query.appId : undefined;
      if ((value ?? '') !== (appId.value ?? '')) {
        appId.value = value;
      }
    },
    { immediate: true },
  );

  // 页内切换应用: 回写本页 query(值未变不重复导航; 本页签未激活时不回写)
  watch(appId, (value) => {
    const current = routeQuery.value;
    if (!current || (current.appId ?? '') === (value ?? '')) {
      return;
    }
    const nextQuery: Record<string, any> = { ...current };
    if (value) {
      nextQuery.appId = value;
    } else {
      delete nextQuery.appId;
    }
    void navigateInCurrentTab({ path: route.path, query: nextQuery });
  });
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <!-- 应用维度: 自动分账规则挂在「应用 × 通道商户」上, 先选应用再维护 -->
    <a-card>
      <a-form layout="inline" class="!mb-0">
        <a-form-item :label="$t('payment.allocAuto.field.app')">
          <AppSelect
            v-model="appId"
            :loader="appOptionLoader"
            :placeholder="$t('payment.allocAuto.selectApp')"
            include-disabled
            style="width: 320px"
          />
        </a-form-item>
      </a-form>
    </a-card>

    <div class="mt-4">
      <AllocAutoConfigCard v-if="appId" :app-id="appId" :adapter="allocAutoConfigAdapter" :readonly="readonly" />
      <a-card v-else size="small">
        <div class="py-6 text-center text-xs text-muted-foreground">
          {{ $t('payment.allocAuto.selectAppHint') }}
        </div>
      </a-card>
    </div>
  </div>
</template>
