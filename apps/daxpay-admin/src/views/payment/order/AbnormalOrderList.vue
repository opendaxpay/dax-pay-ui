<script lang="ts" setup>
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import { computed, onMounted, ref } from 'vue';
  import { useRoute } from 'vue-router';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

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

  defineOptions({ name: 'AbnormalOrderList' });

  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(220);

  const loading = ref(false);
  const actionLoading = ref(false);
  const route = useRoute();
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

  function formatNotifyInfo(raw?: string) {
    if (!raw) return '-';
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      return raw;
    }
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

  // 确认成功: 高危资金操作, 强提示先核实通道状态
  function handleConfirmSuccess(row: AbnormalOrderResult) {
    // 金额不一致: 必须填写处置备注, 走专用弹窗
    if (hasChannelAmountMismatch(row)) {
      remarkTarget.value = row;
      remarkText.value = '';
      remarkVisible.value = true;
      return;
    }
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
      },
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
    } finally {
      remarkSubmitting.value = false;
    }
  }

  // 忽略
  function handleIgnore(row: AbnormalOrderResult) {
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
      },
    });
  }

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    // 支付详情/异常提示跳转: 按路由携带的资金交易号预填查询
    const routeTradeNo = route.query.tradeNo;
    if (typeof routeTradeNo === 'string' && routeTradeNo) {
      queryForm.value.tradeNo = routeTradeNo;
    }
    queryPage();
  });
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

    <a-drawer
      v-model:open="drawerVisible"
      :title="$t('payment.order.abnormalOrder.detail')"
      default-size="720"
      destroy-on-hidden
    >
      <div class="mb-4 space-y-2 text-sm">
        <div>{{ $t('payment.order.field.tradeNo') }}: {{ detail.tradeNo || '-' }}</div>
        <div>{{ $t('payment.order.field.bizOrderNo') }}: {{ detail.bizOrderNo || '-' }}</div>
        <div>{{ $t('payment.order.field.title') }}: {{ detail.title || '-' }}</div>
        <div>{{ $t('payment.order.field.amount') }}: {{ formatAmount(detail.amount) }}</div>
        <div>
          {{ $t('payment.order.abnormalOrder.abnormalType') }}:
          <a-tag color="error">{{ abnormalTypeLabel(detail.abnormalType) }}</a-tag>
        </div>
        <div> {{ $t('payment.order.field.fundStatus') }}: {{ fundStatusLabel(detail.tradeStatus) }} </div>
        <div> {{ $t('payment.order.abnormalOrder.sourceLabel') }}: {{ sourceLabel(detail.source) }} </div>
        <div>{{ $t('payment.order.field.outOrderNo') }}: {{ detail.outOrderNo || '-' }}</div>
        <div>
          {{ $t('payment.order.abnormalOrder.channelStatusLabel') }}:
          {{ fundStatusLabel(detail.channelStatus) }}
        </div>
        <div>
          {{ $t('payment.order.abnormalOrder.handleStatusLabel') }}:
          {{ handleStatusLabel(detail.handleStatus) }}
        </div>
        <div v-if="detail.handler"> {{ $t('payment.order.abnormalOrder.handler') }}: {{ detail.handler }} </div>
        <div v-if="detail.handleTime">
          {{ $t('payment.order.abnormalOrder.handleTime') }}:
          {{ formatDateTime(detail.handleTime) || '-' }}
        </div>
        <div v-if="detail.handleRemark">
          {{ $t('payment.order.abnormalOrder.handleRemark') }}: {{ detail.handleRemark }}
        </div>
      </div>
      <template v-if="detail.callbackNotifyInfo">
        <div class="mb-2 text-sm font-medium">{{ $t('payment.order.abnormalOrder.notifyInfo') }}</div>
        <pre class="max-h-[50vh] overflow-auto rounded bg-muted p-3 text-xs whitespace-pre-wrap break-all">{{
          formatNotifyInfo(detail.callbackNotifyInfo)
        }}</pre>
      </template>
    </a-drawer>

    <!-- 金额不一致的异常单确认成功: 必须填写处置备注 -->
    <a-modal
      v-model:open="remarkVisible"
      :title="$t('payment.order.abnormalOrder.confirmSuccessTitle')"
      :width="520"
      :confirm-loading="remarkSubmitting"
      :ok-text="$t('payment.order.abnormalOrder.confirmSuccess')"
      :cancel-text="$t('common.cancel')"
      @ok="submitRemarkConfirm"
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
