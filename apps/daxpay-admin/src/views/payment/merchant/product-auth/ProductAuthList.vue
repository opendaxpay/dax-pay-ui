<script lang="ts" setup>
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import { onMounted, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { PageTitleBar } from '@daxpay/ui-biz/components/page-title-bar';
  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';
  import { useDynamicTabTitle } from '@daxpay/ui-biz/hooks/useDynamicTabTitle';

  import { MerchantApi, type MerchantInfo } from '#/api/payment/merchant/merchant.api';
  import { MchProductConfigApi, type MchProductConfigResult } from '#/api/payment/merchant/product-config.api';
  import ChannelLogo from '#/components/channel/ChannelLogo.vue';
  import RouteQueryMissingState from '#/components/route/RouteQueryMissingState.vue';
  import { PermCodes } from '#/constants/perm-codes';
  import { channelI18nMap, channelNameMap } from '#/enums/payment';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import { useRequiredRouteQuery } from '#/hooks/useRequiredRouteQuery';

  defineOptions({ name: 'ProductAuthList' });

  const router = useRouter();

  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(160);

  // 必填路由参数守卫：缺少 mchNo 时提示并回退
  const routeContext = useRequiredRouteQuery({
    keys: ['mchNo'],
    messageKey: 'payment.common.route.missingMchNo',
    fallbackPath: '/payment/merchant',
  });
  // 模板不解包普通对象, 必须解构为顶层绑定, 否则缺参占位恒不渲染
  const { isValid: routeValid } = routeContext;
  const { setTabObjectTitle } = useDynamicTabTitle($t('menu.payment.merchant.productAuth'));

  const loading = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();

  // 商户信息(标题栏展示商户名)
  const merchantInfo = ref<MerchantInfo>({});

  // 产品授权全集(含未配置行)
  const productList = ref<MchProductConfigResult[]>([]);

  // 来源词条映射: platform_default/platform_open/platform_block
  const sourceKeyMap: Record<string, string> = {
    platform_default: 'payment.merchant.productAuth.source.platformDefault',
    platform_open: 'payment.merchant.productAuth.source.platformOpen',
    platform_block: 'payment.merchant.productAuth.source.platformBlock',
  };

  // 来源标签配色: 平台默认为中性, 平台开通为成功, 平台封禁为错误
  const sourceColorMap: Record<string, string> = {
    platform_default: 'default',
    platform_open: 'green',
    platform_block: 'red',
  };

  /**
   * 获取通道名称(优先走通道枚举国际化)
   */
  function getChannelName(channel: string) {
    if (!channel) return '-';
    const i18nKey = channelI18nMap[channel];
    if (i18nKey) {
      return $t(i18nKey);
    }
    return channelNameMap[channel] || channel;
  }

  /**
   * 获取来源标签文案(未知编码回退后端本地化名)
   */
  function getSourceLabel(row: MchProductConfigResult) {
    const key = sourceKeyMap[row.source || ''];
    return key ? $t(key) : row.sourceName || row.source || '-';
  }

  /**
   * 加载商户信息(展示商户名 + 动态页签标题)
   */
  function loadMerchantInfo() {
    const mchNo = routeContext.query.value.mchNo;
    if (!mchNo) return;
    MerchantApi.findByMchNo(mchNo)
      .then(({ data }) => {
        merchantInfo.value = data || {};
        // 页签标题动态化为「{商户名} · 产品授权」
        setTabObjectTitle(data?.mchName || '');
      })
      .catch(() => {
        // 商户名为辅助展示, 拉取失败不阻塞授权列表
      });
  }

  /**
   * 加载产品授权全集
   */
  function loadProductList() {
    const mchNo = routeContext.query.value.mchNo;
    if (!mchNo) return;
    loading.value = true;
    MchProductConfigApi.findAllByMchNo(mchNo)
      .then(({ data }) => {
        productList.value = data || [];
        loading.value = false;
      })
      .catch(() => {
        loading.value = false;
      });
  }

  /**
   * 切换可用状态(写显式配置: 开=平台开通, 关=平台封禁)
   */
  function handleToggleEnable(row: MchProductConfigResult, enable: boolean) {
    confirm({
      content: enable
        ? $t('payment.merchant.productAuth.confirmOpen')
        : $t('payment.merchant.productAuth.confirmBlock'),
      okText: enable ? $t('payment.merchant.productAuth.action.open') : $t('payment.merchant.productAuth.action.block'),
      cancelText: $t('common.cancelText'),
      onOk: () =>
        MchProductConfigApi.updateEnable({
          mchNo: routeContext.query.value.mchNo!,
          product: row.product!,
          channel: row.channel!,
          enable,
        }).then(() => {
          message.success($t('common.operationSuccess'));
          loadProductList();
        }),
    });
  }

  /**
   * 恢复继承(删除显式配置回归默认放行, 幂等)
   */
  function handleResetInherit(row: MchProductConfigResult) {
    confirm({
      content: $t('payment.merchant.productAuth.confirmReset'),
      okText: $t('payment.merchant.productAuth.action.resetInherit'),
      cancelText: $t('common.cancelText'),
      onOk: () =>
        MchProductConfigApi.resetInherit({
          mchNo: routeContext.query.value.mchNo!,
          channel: row.channel!,
          product: row.product!,
        }).then(() => {
          message.success($t('payment.merchant.productAuth.resetSuccess'));
          loadProductList();
        }),
    });
  }

  /**
   * 返回商户工作台
   */
  function handleBack() {
    router.push({
      path: '/payment/merchant/manage',
      query: { mchNo: routeContext.query.value.mchNo },
    });
  }

  onMounted(() => {
    if (!routeContext.isValid.value) {
      return;
    }
    loadMerchantInfo();
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    loadProductList();
  });
</script>

<template>
  <RouteQueryMissingState
    v-if="!routeValid"
    :description="$t('payment.common.route.missingMchNo')"
    :back-text="$t('payment.merchant.workbench.workbench.backToList')"
    @back="routeContext.goFallback"
  />
  <div v-else class="m-3">
    <a-card variant="borderless" class="rounded-xl shadow-sm">
      <template #title>
        <PageTitleBar
          back
          :title="$t('menu.payment.merchant.productAuth')"
          :name="merchantInfo.mchName || ''"
          @back="handleBack"
        />
      </template>

      <!-- 授权规则说明卡(默认放行/显式封禁/恢复继承语义) -->
      <div class="mb-4">
        <a-alert
          type="info"
          show-icon
          :message="$t('payment.merchant.productAuth.rule')"
          :description="$t('payment.merchant.productAuth.ruleDesc')"
        />
      </div>

      <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: loadProductList }"> </vxe-toolbar>
      <vxe-table ref="xTable" :row-config="{ keyField: 'product' }" :data="productList" :loading="loading">
        <vxe-column type="seq" :title="$t('common.seq')" width="60" align="center" />
        <!-- 所属通道 -->
        <vxe-column :title="$t('payment.merchant.productAuth.field.channel')" :width="180">
          <template #default="{ row }">
            <div class="flex items-center gap-2">
              <ChannelLogo :channel="row.channel" :size="24" />
              <span>{{ getChannelName(row.channel) }}</span>
            </div>
          </template>
        </vxe-column>
        <!-- 产品名称 -->
        <vxe-column field="name" :title="$t('payment.merchant.productAuth.field.name')" :min-width="180">
          <template #default="{ row }">
            <span>{{ row.name || '-' }}</span>
            <!-- 平台产品总闸已停用标识 -->
            <a-tag v-if="row.platformEnabled === false" class="!ml-2" color="orange">
              {{ $t('payment.merchant.productAuth.productDisabled') }}
            </a-tag>
          </template>
        </vxe-column>
        <!-- 产品编码 -->
        <vxe-column
          field="product"
          :title="$t('payment.merchant.productAuth.field.product')"
          :min-width="160"
          show-overflow
        />
        <!-- 来源 -->
        <vxe-column :title="$t('payment.merchant.productAuth.field.source')" :width="120">
          <template #default="{ row }">
            <a-tag :color="sourceColorMap[row.source] || 'default'">{{ getSourceLabel(row) }}</a-tag>
          </template>
        </vxe-column>
        <!-- 可用状态 -->
        <vxe-column :title="$t('payment.merchant.productAuth.field.enable')" :width="100" align="center">
          <template #default="{ row }">
            <a-tag :color="row.enable ? 'green' : 'red'">
              {{
                row.enable ? $t('payment.merchant.productAuth.enableOn') : $t('payment.merchant.productAuth.enableOff')
              }}
            </a-tag>
          </template>
        </vxe-column>
        <!-- 平台总闸状态 -->
        <vxe-column :title="$t('payment.merchant.productAuth.field.platformEnabled')" :width="120" align="center">
          <template #default="{ row }">
            <a-tag :color="row.platformEnabled ? 'green' : 'orange'">
              {{
                row.platformEnabled
                  ? $t('payment.merchant.productAuth.platformOn')
                  : $t('payment.merchant.productAuth.platformOff')
              }}
            </a-tag>
          </template>
        </vxe-column>
        <vxe-column fixed="right" :width="actionColumnWidth" :show-overflow="false" :title="$t('common.operation')">
          <template #default="{ row }">
            <a-space :size="2">
              <template #separator>
                <a-divider type="vertical" />
              </template>
              <template v-if="hasPermission(PermCodes.Merchant.ProductConfig.MANAGE)">
                <!-- 平台产品已停用: 开通按钮禁用并提示 -->
                <a-tooltip
                  v-if="row.platformEnabled === false && !row.enable"
                  :title="$t('payment.merchant.productAuth.platformDisabledTip')"
                >
                  <span>
                    <a-button type="link" size="small" disabled>
                      {{ $t('payment.merchant.productAuth.action.open') }}
                    </a-button>
                  </span>
                </a-tooltip>
                <!-- 当前不可用 → 显式开通 -->
                <a-button v-else-if="!row.enable" type="link" size="small" @click="handleToggleEnable(row, true)">
                  {{ $t('payment.merchant.productAuth.action.open') }}
                </a-button>
                <!-- 当前可用 → 显式封禁 -->
                <a-button v-else type="link" size="small" danger @click="handleToggleEnable(row, false)">
                  {{ $t('payment.merchant.productAuth.action.block') }}
                </a-button>
                <!-- 已显式配置行可恢复继承 -->
                <a-button v-if="row.configured" type="link" size="small" @click="handleResetInherit(row)">
                  {{ $t('payment.merchant.productAuth.action.resetInherit') }}
                </a-button>
              </template>
              <span v-else>-</span>
            </a-space>
          </template>
        </vxe-column>
        <!-- 空态 -->
        <template #empty>
          <div class="py-8 text-center text-muted-foreground">
            {{ $t('payment.merchant.productAuth.empty') }}
          </div>
        </template>
      </vxe-table>
    </a-card>
  </div>
</template>
