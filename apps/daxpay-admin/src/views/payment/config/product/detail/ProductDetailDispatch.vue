<script lang="ts" setup>
  import { computed, onMounted, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { PayProductConfigApi } from '#/api/payment/config/pay-product-config.api';
  import { PayProductApi, type PayProductResult } from '#/api/payment/masterdata/product.api';
  import { productI18nMap, productNameMap } from '#/enums/payment';
  import { useMessage } from '#/hooks/useMessage';
  import { getProductConsole } from '#/views/payment/shared/productConsoleRegistry';

  import MerchantOnlyConsole from './MerchantOnlyConsole.vue';
  import ProductWxCapabilityConsole from './ProductWxCapabilityConsole.vue';

  defineOptions({ name: 'ProductDetailDispatch' });

  const route = useRoute();
  const router = useRouter();

  const product = ref(String(route.query.product || ''));
  const channel = ref(String(route.query.channel || ''));
  const sandbox = ref(String(route.query.sandbox || 'false') === 'true');
  const childRef = ref<null | { init: (sandbox: boolean) => void }>(null);

  const { confirm, message } = useMessage();

  // 产品详情(启停状态/能力/在线状态, 头部启停开关与通用落地页共用)
  const productDetail = ref<PayProductResult>({});
  // 详情是否已加载完成(仅用于区分"未加载"与"规划中", 不阻塞工作台渲染)
  const detailLoaded = ref(false);
  // 启停开关强制刷新 key(取消确认/失败时回滚开关状态)
  const enabledRefreshKey = ref(0);

  /// 产品前端能力登记项: 决定渲染专属工作台还是通用落地页
  const consoleEntry = computed(() => getProductConsole(product.value));

  /// 专属产品工作台组件(未实现的产品为空, 回退通用落地页)
  const currentConsole = computed(() => consoleEntry.value.console);

  /// 是否为规划中产品(通道未实连, 与"配置页未实现"语义区分)
  const isPlanned = computed(() => detailLoaded.value && productDetail.value.online === false);

  /**
   * 加载产品详情(启停状态/能力/在线状态)
   */
  async function loadDetail() {
    if (!product.value) return;
    try {
      const { data } = await PayProductApi.findByCode(product.value);
      productDetail.value = data || {};
    } catch {
      productDetail.value = {};
    } finally {
      detailLoaded.value = true;
    }
  }

  /**
   * 切换产品启停(启停入口在详情页头部, 二次确认)
   */
  function handleEnabledSwitch(enabled: boolean) {
    const title = enabled ? $t('common.enableConfirm') : $t('common.disableConfirm');
    const content = enabled ? $t('common.productEnableContent') : $t('common.productDisableContent');
    confirm({
      title,
      content,
      onOk: () => {
        return PayProductConfigApi.switchEnabled(product.value, enabled)
          .then(() => {
            productDetail.value.enabled = enabled;
            message.success($t('common.operationSuccess'));
          })
          .catch(() => {
            enabledRefreshKey.value++;
            message.error($t('common.operationFailed'));
          });
      },
      onCancel: () => {
        enabledRefreshKey.value++;
      },
    });
  }

  /**
   * 返回产品列表
   */
  function handleBack() {
    router.push({ path: '/payment/config/product' });
  }

  /**
   * 路由上下文在产品工作台渲染前即已确定(直接取 query), 避免首屏先渲染通用落地页再切换造成闪烁
   */

  /**
   * 产品展示名称: 优先走 i18n 映射, 未知产品展示友好提示
   */
  const productName = computed(() => {
    const i18nKey = productI18nMap[product.value];
    if (i18nKey) {
      return $t(i18nKey);
    }
    if (product.value) {
      return productNameMap[product.value] || product.value;
    }
    return '-';
  });

  onMounted(() => {
    loadDetail();
  });

  // 专属工作台挂载后传递 sandbox 参数
  // 监听模板 ref 而非组件引用: 异步组件(defineAsyncComponent)解析完成后 ref 才会赋值,
  // 此处能同时覆盖首屏挂载与切换产品后的重新挂载
  watch(
    childRef,
    (inst) => {
      if (inst) {
        inst.init(sandbox.value);
      }
    },
    { flush: 'post' },
  );
</script>

<template>
  <div class="m-3">
    <a-card variant="borderless" class="rounded-xl shadow-sm">
      <template #title>
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <a-button
              type="text"
              class="flex items-center justify-center rounded-full hover:bg-accent"
              @click="handleBack"
            >
              <template #icon>
                <IconifyIcon icon="ant-design:arrow-left-outlined" class="text-lg" />
              </template>
            </a-button>
            <span class="text-lg font-bold text-foreground">{{ productName }}</span>
          </div>
          <div class="flex items-center gap-2 text-sm text-muted-foreground">
            <!-- 产品启停开关(规划中产品无启停语义, 不渲染) -->
            <a-tooltip v-if="!isPlanned" :title="$t('payment.constant.product.productConfig.enabledTip')">
              <span class="flex items-center gap-2">
                <span class="text-xs">{{ $t('payment.constant.product.productConfig.statusLabel') }}</span>
                <a-switch
                  :key="`enabled-${product}-${enabledRefreshKey}`"
                  :checked="productDetail.enabled"
                  :checked-children="$t('common.enable')"
                  :un-checked-children="$t('common.disable')"
                  size="small"
                  @change="(val: any) => handleEnabledSwitch(!!val)"
                />
              </span>
            </a-tooltip>
            <span v-if="sandbox" class="flex items-center gap-1">
              <IconifyIcon icon="ant-design:experiment-filled" class="text-amber-500 text-sm" />
              {{ $t('payment.constant.product.productConfig.sandboxLabel') }}
            </span>
            <span v-else class="flex items-center gap-1">
              <IconifyIcon icon="ant-design:setting-filled" class="text-blue-500 text-sm" />
              {{ $t('payment.constant.product.productConfig.prodLabel') }}
            </span>
          </div>
        </div>
      </template>

      <!-- 规划中产品(通道未实连): 与"配置页未实现"区分, 不提供任何配置入口 -->
      <div v-if="isPlanned" class="flex flex-col items-center justify-center py-16">
        <IconifyIcon icon="ant-design:clock-circle-outlined" class="text-4xl text-muted-foreground mb-4" />
        <p class="text-base text-muted-foreground mb-2">
          {{ $t('payment.constant.product.productConsole.planned') }}
        </p>
      </div>

      <!-- 专属产品工作台 -->
      <div v-else-if="currentConsole">
        <component :is="currentConsole" ref="childRef" />
      </div>

      <!-- wxApp 形态兜底: 已登记专属工作台的产品不会走到此分支, 仅新产品漏登记时保底 -->
      <ProductWxCapabilityConsole v-else-if="consoleEntry.platformConfig === 'wxApp'" :product="product" />

      <!-- 无平台级配置: 通用落地页(产品概览 + 通道商户入口 + 参数指引), 不再落到空态 -->
      <MerchantOnlyConsole
        v-else
        :product="product"
        :channel="channel"
        :sandbox="sandbox"
        :entry="consoleEntry"
        :detail="productDetail"
      />
    </a-card>
  </div>
</template>
