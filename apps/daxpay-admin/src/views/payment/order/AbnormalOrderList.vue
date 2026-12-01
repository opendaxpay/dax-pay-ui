<script lang="ts" setup>
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import { computed, onMounted, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { NameNoCell } from '@daxpay/ui-biz/components/name-no-cell';
  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';
  import { formatFen as formatAmount, toNumber } from '@daxpay/ui-biz/utils/pay-amount';

  import { merchantOptionLoader } from '#/api/payment/merchant/merchant.api';
  import {
    AbnormalOrderApi,
    type AbnormalOrderQuery,
    type AbnormalOrderResult,
  } from '#/api/payment/order/abnormal-order.api';
  import { BQuery, type QueryField } from '#/components/query';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';

  import AbnormalOrderDetailDrawer from './AbnormalOrderDetailDrawer.vue';

  defineOptions({ name: 'AbnormalOrderList' });

  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(220);

  const loading = ref(false);
  const actionLoading = ref(false);
  const route = useRoute();
  const router = useRouter();
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();
  const queryForm = ref<AbnormalOrderQuery>({});
  const pageConfig = ref({ currentPage: 1, pageSize: 10, total: 0 });
  const tableData = ref<AbnormalOrderResult[]>([]);

  const drawerVisible = ref(false);
  const detail = ref<AbnormalOrderResult>({});

  // 金额不一致的异常单确认成功时必须填写处置备注(后端强制校验), 走专用弹窗
  const remarkVisible = ref(false);
  const remarkText = ref('');
  const remarkSubmitting = ref(false);
  const remarkTarget = ref<AbnormalOrderResult>();
  // 备注弹窗挂起的处置结果回填(抽屉底部按钮等待提交/取消后关抽屉)
  let remarkPendingResolve: ((ok: boolean) => void) | null = null;

  // 待处置但有处置权限时的底部提示(抽屉左侧灰字)
  const drawerPendingTip = computed(() => {
    if (hasPermission(PermCodes.Trade.AbnormalOrder.MANAGE)) {
      return $t('payment.order.abnormalOrder.footManageTip');
    }
    return $t('payment.order.abnormalOrder.footNoPermTip');
  });

  // 异常类型选项(前端枚举, 不依赖后端字典)
  const abnormalTypeOptions = computed(() => [
    // 关单后收款
    { label: $t('payment.order.abnormalOrder.typeClosePaid'), value: 'close_paid' },
    // 失败后收款
    { label: $t('payment.order.abnormalOrder.typeFailPaid'), value: 'fail_paid' },
    // 撤销后收款
    { label: $t('payment.order.abnormalOrder.typeCancelPaid'), value: 'cancel_paid' },
    // 金额不一致
    { label: $t('payment.order.abnormalOrder.typeAmountMismatch'), value: 'amount_mismatch' },
    // 成功后状态冲突
    { label: $t('payment.order.abnormalOrder.typeSuccessConflict'), value: 'success_conflict' },
  ]);

  // 发现来源选项
  const sourceOptions = computed(() => [
    // 通道回调
    { label: $t('payment.order.abnormalOrder.sourceCallback'), value: 'callback' },
    // 同步查单
    { label: $t('payment.order.abnormalOrder.sourceSync'), value: 'sync' },
    // 定时任务
    { label: $t('payment.order.abnormalOrder.sourceJob'), value: 'job' },
  ]);

  // 处理状态选项
  const handleStatusOptions = computed(() => [
    // 待处理
    { label: $t('payment.order.abnormalOrder.statusPending'), value: 'pending' },
    // 已确认成功
    { label: $t('payment.order.abnormalOrder.statusConfirmed'), value: 'confirmed' },
    // 已忽略
    { label: $t('payment.order.abnormalOrder.statusIgnored'), value: 'ignored' },
  ]);

  const queryFields = computed<QueryField[]>(() => [
    {
      type: 'string',
      field: 'tradeNo',
      // 资金交易号
      name: $t('payment.order.field.tradeNo'),
      placeholder: $t('payment.order.placeholder.tradeNo'),
    },
    {
      type: 'string',
      field: 'bizOrderNo',
      // 商户订单号
      name: $t('payment.order.field.bizOrderNo'),
      placeholder: $t('payment.order.placeholder.bizOrderNo'),
    },
    {
      // 商户
      type: 'merchant',
      field: 'mchNo',
      name: $t('payment.order.field.merchant'),
    },
    {
      type: 'list',
      field: 'abnormalType',
      // 异常类型
      name: $t('payment.order.abnormalOrder.abnormalType'),
      selectList: abnormalTypeOptions.value,
    },
    {
      type: 'list',
      field: 'source',
      // 发现来源
      name: $t('payment.order.abnormalOrder.sourceLabel'),
      selectList: sourceOptions.value,
    },
    {
      type: 'list',
      field: 'handleStatus',
      // 处理状态
      name: $t('payment.order.abnormalOrder.handleStatusLabel'),
      selectList: handleStatusOptions.value,
    },
    {
      type: 'string',
      field: 'outOrderNo',
      // 通道订单号
      name: $t('payment.order.field.outOrderNo'),
    },
  ]);

  function abnormalTypeLabel(type?: string) {
    const hit = abnormalTypeOptions.value.find((o) => o.value === type);
    return hit ? hit.label : type || '-';
  }

  function sourceLabel(source?: string) {
    const hit = sourceOptions.value.find((o) => o.value === source);
    return hit ? hit.label : source || '-';
  }

  // 资金状态翻译(复用资金凭证状态词条)
  function fundStatusLabel(status?: string): string {
    if (!status) return '-';
    return $t(`payment.order.fundStatus.${status}`);
  }

  // 处理状态颜色
  function handleStatusColor(status?: string): string {
    if (status === 'pending') return 'warning';
    if (status === 'confirmed') return 'success';
    return 'default';
  }

  // 处理状态翻译
  function handleStatusLabel(status?: string): string {
    if (status === 'pending') return $t('payment.order.abnormalOrder.statusPending');
    if (status === 'confirmed') return $t('payment.order.abnormalOrder.statusConfirmed');
    if (status === 'ignored') return $t('payment.order.abnormalOrder.statusIgnored');
    return status || '-';
  }

  async function queryPage() {
    loading.value = true;
    try {
      const { data } = await AbnormalOrderApi.page({
        ...queryForm.value,
        current: pageConfig.value.currentPage,
        size: pageConfig.value.pageSize,
      });
      tableData.value = data?.records || [];
      pageConfig.value.total = Number(data?.total || 0);
    } finally {
      loading.value = false;
    }
  }

  function resetQuery() {
    queryForm.value = {};
    pageConfig.value.currentPage = 1;
    queryPage();
  }

  async function handleView(row: AbnormalOrderResult) {
    drawerVisible.value = true;
    detail.value = row;
    if (row.id) {
      const { data } = await AbnormalOrderApi.getById(row.id);
      if (data) {
        detail.value = data;
      }
    }
  }

  /**
   * 通道金额与订单金额是否不一致(通道金额缺失视为无差异)
   */
  function hasChannelAmountMismatch(row: AbnormalOrderResult): boolean {
    if (row.channelAmount === null || row.channelAmount === undefined) {
      return false;
    }
    return toNumber(row.channelAmount) !== toNumber(row.amount);
  }

  // 确认成功: 高危资金操作, 强提示先核实通道状态; 返回是否处置成功(供抽屉关闭判定)
  function handleConfirmSuccess(row: AbnormalOrderResult): Promise<boolean> {
    // 金额不一致: 必须填写处置备注, 走专用弹窗, 提交(或取消)后回填结果
    if (hasChannelAmountMismatch(row)) {
      remarkTarget.value = row;
      remarkText.value = '';
      remarkVisible.value = true;
      return new Promise((resolve) => {
        remarkPendingResolve = resolve;
      });
    }
    return new Promise((resolve) => {
      confirm({
        title: $t('payment.order.abnormalOrder.confirmSuccessTitle'),
        content: $t('payment.order.abnormalOrder.confirmSuccessContent'),
        okText: $t('payment.order.abnormalOrder.confirmSuccess'),
        cancelText: $t('common.cancel'),
        onOk: async () => {
          await AbnormalOrderApi.confirmSuccess(row.id!);
          // 确认成功已发起
          message.success($t('payment.order.abnormalOrder.confirmSuccessDone'));
          queryPage();
          resolve(true);
        },
        onCancel: () => resolve(false),
      });
    });
  }

  /**
   * 金额不一致异常单: 提交带处置备注的确认成功
   */
  async function submitRemarkConfirm() {
    const target = remarkTarget.value;
    if (!target?.id) {
      return;
    }
    if (!remarkText.value.trim()) {
      // 金额不一致时后端强制要求备注, 前端先提示
      message.warning($t('payment.order.abnormalOrder.remarkRequired'));
      return;
    }
    remarkSubmitting.value = true;
    try {
      await AbnormalOrderApi.confirmSuccess(target.id, remarkText.value.trim());
      remarkVisible.value = false;
      // 确认成功已发起
      message.success($t('payment.order.abnormalOrder.confirmSuccessDone'));
      queryPage();
      resolveRemarkPending(true);
    } finally {
      remarkSubmitting.value = false;
    }
  }

  /**
   * 备注弹窗关闭/取消(未提交)时回填失败结果, 避免抽屉等待悬挂
   */
  function handleRemarkCancel() {
    resolveRemarkPending(false);
  }

  /**
   * 回填备注弹窗的处置结果
   */
  function resolveRemarkPending(ok: boolean) {
    remarkPendingResolve?.(ok);
    remarkPendingResolve = null;
  }

  // 忽略; 返回是否处置成功(供抽屉关闭判定)
  function handleIgnore(row: AbnormalOrderResult): Promise<boolean> {
    return new Promise((resolve) => {
      confirm({
        title: $t('payment.order.abnormalOrder.ignoreTitle'),
        content: $t('payment.order.abnormalOrder.ignoreContent'),
        okText: $t('payment.order.abnormalOrder.ignore'),
        cancelText: $t('common.cancel'),
        onOk: async () => {
          await AbnormalOrderApi.ignore(row.id!);
          // 已忽略
          message.success($t('payment.order.abnormalOrder.ignoreDone'));
          queryPage();
          resolve(true);
        },
        onCancel: () => resolve(false),
      });
    });
  }

  /**
   * 清除一次性预填参数 tradeNo(消费后清参)
   *
   * 仅在菜单开启 query_sync(页签按 path 记账, meta.fullPathKey=false)时清理:
   * 清参会改变 fullPath, 页签 key 若含 query 会裂出独立页签, 且 keep-alive 实例名变化导致整页重挂(预填丢失);
   * 按 path 记账时页签 key 稳定, 清参只影响地址栏, 组件实例与查询表单保持。
   */
  function clearTradeNoQuery() {
    if (route.meta.fullPathKey !== false || !route.query.tradeNo) {
      return;
    }
    const restQuery = { ...route.query };
    delete restQuery.tradeNo;
    void router.replace({ path: route.path, query: restQuery });
  }

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    // 支付详情/异常提示跳转: 按路由携带的资金交易号预填查询
    const routeTradeNo = route.query.tradeNo;
    if (typeof routeTradeNo === 'string' && routeTradeNo) {
      queryForm.value.tradeNo = routeTradeNo;
      // 预填只消费一次: 读入后清掉 URL 参数, 避免页签切换/刷新一直带着该筛选条件
      clearTradeNoQuery();
    }
    queryPage();
  });

  // 同路由 query 变化时(keep-alive 复用组件不再走 onMounted)重新预填并查询
  watch(
    () => route.query.tradeNo,
    (tradeNo) => {
      if (typeof tradeNo === 'string' && tradeNo) {
        queryForm.value.tradeNo = tradeNo;
        pageConfig.value.currentPage = 1;
        clearTradeNoQuery();
        queryPage();
      }
    },
  );
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <a-card>
      <BQuery
        :fields="queryFields"
        :merchant-loader="merchantOptionLoader"
        :query-params="queryForm"
        @query="queryPage"
        @reset="resetQuery"
      />
    </a-card>

    <div class="mt-4">
      <a-card>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }" />
        <vxe-table ref="xTable" :row-config="{ keyField: 'id' }" :data="tableData" :loading="loading">
          <vxe-column type="seq" :title="$t('common.seq')" width="60" align="center" />
          <vxe-column field="tradeNo" :title="$t('payment.order.field.tradeNo')" :min-width="200" show-overflow />
          <vxe-column field="bizOrderNo" :title="$t('payment.order.field.bizOrderNo')" :min-width="170" show-overflow />
          <vxe-column field="amount" :title="$t('payment.order.field.amount')" :min-width="110" align="right">
            <template #default="{ row }">{{ formatAmount(row.amount) }}</template>
          </vxe-column>
          <!-- 通道金额(分, 金额不一致异常时由通道回调带出) -->
          <vxe-column
            field="channelAmount"
            :title="$t('payment.order.abnormalOrder.channelAmount')"
            :min-width="110"
            align="right"
          >
            <template #default="{ row }">{{ formatAmount(row.channelAmount) }}</template>
          </vxe-column>
          <vxe-column field="abnormalType" :title="$t('payment.order.abnormalOrder.abnormalType')" :min-width="120">
            <template #default="{ row }">
              <a-tag color="error">{{ abnormalTypeLabel(row.abnormalType) }}</a-tag>
            </template>
          </vxe-column>
          <vxe-column field="tradeStatus" :title="$t('payment.order.field.fundStatus')" :min-width="100" align="center">
            <template #default="{ row }">{{ fundStatusLabel(row.tradeStatus) }}</template>
          </vxe-column>
          <vxe-column field="source" :title="$t('payment.order.abnormalOrder.sourceLabel')" :min-width="100">
            <template #default="{ row }">{{ sourceLabel(row.source) }}</template>
          </vxe-column>
          <vxe-column field="mchName" :title="$t('payment.order.field.merchant')" :min-width="140">
            <template #default="{ row }">
              <NameNoCell :name="row.mchName" :no="row.mchNo" />
            </template>
          </vxe-column>
          <vxe-column
            field="createTime"
            :title="$t('payment.order.field.createTime')"
            :min-width="170"
            formatter="formatDateTime"
          />
          <vxe-column
            field="handleStatus"
            :title="$t('payment.order.abnormalOrder.handleStatusLabel')"
            :min-width="110"
            align="center"
          >
            <template #default="{ row }">
              <a-tag :color="handleStatusColor(row.handleStatus)">
                {{ handleStatusLabel(row.handleStatus) }}
              </a-tag>
            </template>
          </vxe-column>
          <vxe-column fixed="right" :width="actionColumnWidth" :show-overflow="false" :title="$t('common.operation')">
            <template #default="{ row }">
              <a-space :size="2">
                <template #separator>
                  <a-divider type="vertical" />
                </template>
                <a-button type="link" size="small" @click="handleView(row)">
                  {{ $t('common.view') }}
                </a-button>
                <a-button
                  v-if="row.handleStatus === 'pending' && hasPermission(PermCodes.Trade.AbnormalOrder.MANAGE)"
                  type="link"
                  size="small"
                  :loading="actionLoading"
                  @click="handleConfirmSuccess(row)"
                >
                  {{ $t('payment.order.abnormalOrder.confirmSuccess') }}
                </a-button>
                <!-- 忽略: 单项操作直出(单项不套「更多」下拉) -->
                <a-button
                  v-if="row.handleStatus === 'pending' && hasPermission(PermCodes.Trade.AbnormalOrder.MANAGE)"
                  type="link"
                  size="small"
                  danger
                  @click="handleIgnore(row)"
                >
                  {{ $t('payment.order.abnormalOrder.ignore') }}
                </a-button>
              </a-space>
            </template>
          </vxe-column>
        </vxe-table>
        <vxe-pager
          size="medium"
          :loading="loading"
          :current-page="pageConfig.currentPage"
          :page-size="pageConfig.pageSize"
          :total="pageConfig.total"
          @page-change="
            ({ currentPage, pageSize }) => {
              pageConfig.currentPage = currentPage;
              pageConfig.pageSize = pageSize;
              queryPage();
            }
          "
        />
      </a-card>
    </div>

    <!-- 异常订单详情抽屉(处置动作注入, 复用确认弹窗与 API; 成功后抽屉自行关闭) -->
    <AbnormalOrderDetailDrawer
      v-model:open="drawerVisible"
      :record="detail"
      :pending-tip="drawerPendingTip"
      :confirm-handler="handleConfirmSuccess"
      :ignore-handler="handleIgnore"
      show-merchant
    />

    <!-- 金额不一致的异常单确认成功: 必须填写处置备注 -->
    <a-modal
      v-model:open="remarkVisible"
      :title="$t('payment.order.abnormalOrder.confirmSuccessTitle')"
      :width="520"
      :confirm-loading="remarkSubmitting"
      :ok-text="$t('payment.order.abnormalOrder.confirmSuccess')"
      :cancel-text="$t('common.cancel')"
      @ok="submitRemarkConfirm"
      @cancel="handleRemarkCancel"
    >
      <div class="mb-2 flex items-center justify-between text-sm">
        <span>{{ $t('payment.order.field.amount') }}</span>
        <span class="font-mono">{{ formatAmount(remarkTarget?.amount) }}</span>
      </div>
      <div class="mb-3 flex items-center justify-between text-sm">
        <span>{{ $t('payment.order.abnormalOrder.channelAmount') }}</span>
        <span class="font-mono">{{ formatAmount(remarkTarget?.channelAmount) }}</span>
      </div>
      <div class="mb-1 text-sm">{{ $t('payment.order.abnormalOrder.remarkLabel') }}</div>
      <a-textarea
        v-model:value="remarkText"
        :rows="3"
        :maxlength="200"
        show-count
        :placeholder="$t('payment.order.abnormalOrder.remarkPlaceholder')"
      />
      <div v-if="!remarkText.trim()" class="mt-1 text-xs text-red-500">
        {{ $t('payment.order.abnormalOrder.remarkRequired') }}
      </div>
    </a-modal>
  </div>
</template>
