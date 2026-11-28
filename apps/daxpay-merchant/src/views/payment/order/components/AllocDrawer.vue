<script lang="ts" setup>
  import type { AllocGroupMemberResult } from '@daxpay/ui-biz/components/alloc-group-manage';
  import type { AllocGroupOptionItem } from '@daxpay/ui-biz/components/alloc-group-select';
  import type { AllocReceiverOptionItem } from '@daxpay/ui-biz/components/alloc-receiver-select';

  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { AllocGroupSelect } from '@daxpay/ui-biz/components/alloc-group-select';
  import { AllocReceiverSelect } from '@daxpay/ui-biz/components/alloc-receiver-select';
  import { calcAllocAmount, formatRatioPercent } from '@daxpay/ui-biz/utils/alloc-ratio';

  import { AllocGroupApi, loadAllocGroupOptions } from '#/api/payment/global/alloc-group/alloc-group.api';
  import { loadAllocReceiverOptions } from '#/api/payment/global/alloc-receiver/alloc-receiver-options.api';
  import { AllocOrderApi, type AllocParam, type AllocReceiverParam } from '#/api/payment/order/alloc-order.api';
  import { useMessage } from '#/hooks/useMessage';
  import { yuanToFen } from '#/utils/pay-amount';

  defineOptions({ name: 'AllocDrawer' });

  /**
   * 发起分账抽屉
   *
   * 由列表页/详情页通过 ref.open(row) 调用, 经 fetchDetail 获取 tradeNo/amount/channel/product/channelMchNo,
   * 内部封装分账方式切换 + 校验 + 二次确认 + AllocOrderApi.create 调用。
   * 三条接收方录入路径: 手填账号 / 选择已报备接收方(选中后锁定类型与账号) / 按分账组(只传组号, 金额由后端按比例拆分);
   * 单次分账发起即完结(finishMode=auto), 剩余冻结资金解冻。金额以元采集, 提交时换算为分。
   * 商户号由登录上下文强制, 无需前端传递。
   */
  const props = defineProps<{
    /** 获取含 tradeNo/amount/channel/product/channelMchNo 的订单详情 */
    fetchDetail: (id: string) => Promise<AllocOrderInfo>;
  }>();

  const emit = defineEmits<{ success: [] }>();

  const { confirm, message } = useMessage();

  // 单次分账接收方上限(与后端 @Size(max=50) 及通道侧单次分账上限对齐)
  const MAX_RECEIVERS = 50;

  // 支持分账的支付产品(服务商产品与其余通道不支持, 后端同时拦截)
  const ALLOC_SUPPORTED_PRODUCTS = new Set(['alipay', 'douyin_pay', 'mock_isv', 'mock_pay', 'wechat_pay']);

  // 支付产品 → 支持的分账接收方类型(按产品过滤下拉, 产品缺失时按通道兜底)
  const PRODUCT_RECEIVER_TYPES: Record<string, string[]> = {
    alipay: ['USER_ID', 'LOGIN_NAME'],
    douyin_pay: ['MERCHANT_ID', 'PERSONAL_OPENID'],
    mock_isv: ['MERCHANT_ID', 'USER_ID'],
    mock_pay: ['MERCHANT_ID', 'USER_ID'],
    wechat_pay: ['MERCHANT_ID', 'PERSONAL_OPENID'],
  };

  // 通道 → 支持的分账接收方类型(产品字段缺失时的兜底)
  const CHANNEL_RECEIVER_TYPES: Record<string, string[]> = {
    alipay: ['USER_ID', 'LOGIN_NAME'],
    douyin: ['MERCHANT_ID', 'PERSONAL_OPENID'],
    wechat: ['MERCHANT_ID', 'PERSONAL_OPENID'],
  };

  // 接收方编辑态(金额以元存储, 提交时转分)
  interface AllocReceiverForm {
    /** 分账金额(元) */
    amount?: number;
    /** 是否来自已报备接收方(类型与账号锁定) */
    reported: boolean;
    /** 接收方账号 */
    receiverAccount: string;
    /** 已选报备接收方主键(空=手输账号) */
    receiverId?: string;
    /** 接收方姓名 */
    receiverName: string;
    /** 接收方类型 */
    receiverType: string;
  }

  // 订单信息(只读, open 时回填)
  interface AllocOrderInfo {
    /** 可分金额(分, 即该笔资金可拆分的基数) */
    amount?: number;
    /** 支付通道 */
    channel?: string;
    /** 通道商户号(接收方档案与分账组按通道商户归属) */
    channelMchNo?: string;
    /** 支付产品(判断是否支持分账并分派接收方端点) */
    product?: string;
    /** 原支付资金交易号 */
    tradeNo?: string;
  }

  const visible = ref(false);
  const loading = ref(false);
  const fetching = ref(false);

  const orderInfo = ref<AllocOrderInfo>({});

  // 分账方式: 按接收方金额(逐个填金额) / 按分账组(组内比例由后端拆分)
  const allocMode = ref<'group' | 'receivers'>('receivers');
  // 已选分账组号(下拉绑定值, 按组方式提交, 与 receivers 二选一)
  const selectedGroupNo = ref<string>();
  // 已选分账组(取名称用于确认文案)
  const selectedGroup = ref<AllocGroupOptionItem>();
  // 已选分账组成员(只读预览; 金额为前端按比例估算, 实际由后端计算)
  const groupMembers = ref<AllocGroupMemberResult[]>([]);
  const groupLoading = ref(false);

  const formData = ref<{
    bizAllocNo: string;
    description: string;
    receivers: AllocReceiverForm[];
    title: string;
  }>({
    bizAllocNo: '',
    description: '',
    receivers: [],
    title: '',
  });

  // 当前订单可用的接收方类型(按产品过滤, 产品缺失时按通道兜底)
  const receiverTypeOptions = computed(() => {
    const types =
      PRODUCT_RECEIVER_TYPES[orderInfo.value.product ?? ''] ??
      CHANNEL_RECEIVER_TYPES[orderInfo.value.channel ?? ''] ??
      [];
    return types.map((v) => ({ label: $t(`payment.order.receiverType.${v}`), value: v }));
  });

  // 接收方账号输入提示 key(按类型动态, 类型本身已含通道语义)
  const ACCOUNT_PLACEHOLDER_KEYS: Record<string, string> = {
    LOGIN_NAME: 'payment.order.action.allocAccountPlaceholderLoginName',
    MERCHANT_ID: 'payment.order.action.allocAccountPlaceholderMerchantId',
    PERSONAL_OPENID: 'payment.order.action.allocAccountPlaceholderPersonalOpenid',
    USER_ID: 'payment.order.action.allocAccountPlaceholderUserId',
  };

  /**
   * 接收方账号输入提示(按类型给出账号格式引导)
   */
  function accountPlaceholder(type: string): string {
    // 类型未选时用通用提示
    return $t(ACCOUNT_PLACEHOLDER_KEYS[type] ?? 'payment.order.action.allocReceiverAccountLabel');
  }

  /**
   * 个人 openid 类型必须填写明文姓名(微信/抖音通道硬性要求, 商户号/支付宝类型通道不使用姓名)
   */
  function needName(type: string): boolean {
    return type === 'PERSONAL_OPENID';
  }

  /**
   * 接收方类型展示名(按组预览与接收方明细同口径)
   */
  function receiverTypeText(type?: string): string {
    return type ? $t(`payment.order.receiverType.${type}`) : '-';
  }

  // 可分金额(元, 单次分账即该笔资金可拆分的基数)
  const orderAmountYuan = computed(() => (orderInfo.value.amount ?? 0) / 100);

  // 接收方合计金额(元)
  const totalYuan = computed(() => formData.value.receivers.reduce((sum, r) => sum + (r.amount ?? 0), 0));

  // 合计是否超出可分金额
  const totalExceed = computed(() => totalYuan.value > orderAmountYuan.value);

  // 该支付产品是否支持分账(产品缺失时不拦截, 由后端兜底)
  const unsupportedProduct = computed(
    () => !!orderInfo.value.product && !ALLOC_SUPPORTED_PRODUCTS.has(orderInfo.value.product),
  );

  // 接收方已达上限
  const receiverLimitReached = computed(() => formData.value.receivers.length >= MAX_RECEIVERS);

  // 按分账组发起时的预计分账合计(元): 各成员 floor(可分金额 × 比例/10000) 之和, 尾差留存商户
  const groupTotalYuan = computed(
    () =>
      groupMembers.value.reduce((sum, member) => sum + calcAllocAmount(orderInfo.value.amount ?? 0, member.ratio), 0) /
      100,
  );

  /**
   * 生成默认商户分账单号(幂等键, 同一商户不可重复)
   */
  function genBizAllocNo(): string {
    const ts = Date.now();
    const rand = Math.floor(Math.random() * 9000) + 1000;
    return `ALLOC${ts}${rand}`;
  }

  /**
   * 新建一行空接收方
   */
  function createReceiver(): AllocReceiverForm {
    return {
      amount: undefined,
      receiverAccount: '',
      receiverId: undefined,
      receiverName: '',
      receiverType: '',
      reported: false,
    };
  }

  /**
   * 打开抽屉(先查详情拿 tradeNo/amount/channel/product/channelMchNo)
   */
  async function open(row: { id?: string }) {
    visible.value = true;
    fetching.value = true;
    try {
      const detail = await props.fetchDetail(row.id!);
      orderInfo.value = detail;
      // 每次打开回到默认的「按接收方金额」方式, 清掉上次的分账组选择
      allocMode.value = 'receivers';
      selectedGroupNo.value = undefined;
      selectedGroup.value = undefined;
      groupMembers.value = [];
      formData.value = {
        bizAllocNo: genBizAllocNo(),
        description: '',
        // 默认预置一行空接收方
        receivers: [createReceiver()],
        title: '',
      };
    } finally {
      fetching.value = false;
    }
  }

  /**
   * 选择分账组: 读取组成员做比例与预计金额预览(实际金额由后端按比例计算)
   */
  function handleGroupChange(item?: AllocGroupOptionItem) {
    selectedGroup.value = item;
    selectedGroupNo.value = item?.groupNo;
    groupMembers.value = [];
    if (!item?.groupNo) {
      return;
    }
    groupLoading.value = true;
    AllocGroupApi.memberList(item.groupNo)
      .then((res) => {
        groupMembers.value = res.data ?? [];
      })
      .catch(() => {
        groupMembers.value = [];
      })
      .finally(() => {
        groupLoading.value = false;
      });
  }

  /**
   * 添加接收方行(单次上限 50 个)
   */
  function addReceiver() {
    if (receiverLimitReached.value) {
      message.warning($t('payment.order.alloc.maxReceivers', { max: MAX_RECEIVERS }));
      return;
    }
    formData.value.receivers.push(createReceiver());
  }

  /**
   * 删除接收方行(至少保留一行)
   */
  function removeReceiver(index: number) {
    if (formData.value.receivers.length > 1) {
      formData.value.receivers.splice(index, 1);
    }
  }

  /**
   * 选择已报备接收方: 回填类型/账号/姓名并锁定类型, 清空时恢复手输
   */
  function handleReceiverPick(receiver: AllocReceiverForm, item?: AllocReceiverOptionItem) {
    if (!item) {
      receiver.receiverId = undefined;
      receiver.reported = false;
      receiver.receiverType = '';
      receiver.receiverAccount = '';
      receiver.receiverName = '';
      return;
    }
    receiver.receiverId = item.id;
    receiver.receiverType = item.receiverType ?? '';
    receiver.receiverAccount = item.receiverAccount ?? '';
    receiver.receiverName = item.receiverName ?? '';
    receiver.reported = true;
  }

  /**
   * 表单校验, 返回首个错误提示(无错误返回 null)
   */
  function validateForm(): null | string {
    if (!formData.value.bizAllocNo.trim()) {
      return $t('payment.order.action.allocBizAllocNoPlaceholder');
    }
    // 分账标题必输
    if (!formData.value.title.trim()) {
      return $t('payment.order.action.allocValidateTitle');
    }
    // 按分账组: 只校验是否选组, 成员条数与金额由后端按组内比例计算
    if (allocMode.value === 'group') {
      return selectedGroupNo.value ? null : $t('payment.order.alloc.groupRequired');
    }
    if (formData.value.receivers.length === 0) {
      return $t('payment.order.action.allocReceiverRequired');
    }
    if (formData.value.receivers.length > MAX_RECEIVERS) {
      return $t('payment.order.alloc.maxReceivers', { max: MAX_RECEIVERS });
    }
    for (const r of formData.value.receivers) {
      if (!r.receiverType) {
        return $t('payment.order.action.allocValidateType');
      }
      if (!r.receiverAccount.trim()) {
        return $t('payment.order.action.allocValidateAccount');
      }
      // 个人 openid 接收方姓名必填(微信/抖音通道要求, 与后端策略校验对齐)
      if (needName(r.receiverType) && !r.receiverName.trim()) {
        return $t('payment.order.action.allocValidateName');
      }
      if (r.amount == null || r.amount < 0.01) {
        return $t('payment.order.action.allocValidateAmount');
      }
    }
    if (totalExceed.value) {
      return $t('payment.order.action.allocTotalExceed');
    }
    return null;
  }

  /**
   * 提交发起分账(校验 → 二次确认 → 调用 API)
   * 表单金额以元采集, 提交时前端换算为分; finishMode 固定 auto(单次分账发起即完结)
   */
  function submit() {
    if (unsupportedProduct.value) {
      message.warning($t('payment.order.alloc.unsupportedProduct'));
      return;
    }
    const error = validateForm();
    if (error) {
      message.warning(error);
      return;
    }
    // 按分账组: 只提交组号, 条数与金额由后端按组内比例计算
    if (allocMode.value === 'group') {
      submitByGroup(selectedGroupNo.value!);
      return;
    }
    const param: AllocParam = {
      bizAllocNo: formData.value.bizAllocNo.trim(),
      description: formData.value.description.trim() || undefined,
      finishMode: 'auto',
      receivers: formData.value.receivers.map<AllocReceiverParam>((r) => ({
        amount: yuanToFen(r.amount) ?? 0,
        receiverAccount: r.receiverAccount.trim(),
        receiverName: r.receiverName.trim() || undefined,
        receiverType: r.receiverType,
      })),
      title: formData.value.title.trim(),
      tradeNo: orderInfo.value.tradeNo,
    };
    confirm({
      content: $t('payment.order.action.allocConfirmContent', {
        amount: totalYuan.value.toFixed(2),
      }),
      onOk() {
        loading.value = true;
        return AllocOrderApi.create(param)
          .then(() => {
            message.success($t('payment.order.action.allocSuccess'));
            visible.value = false;
            emit('success');
          })
          .finally(() => {
            loading.value = false;
          });
      },
      title: $t('payment.order.action.allocConfirmTitle'),
    });
  }

  /**
   * 按分账组发起(只传组号与公共字段, 不传 receivers; 预计金额仅供确认框展示)
   */
  function submitByGroup(groupNo: string) {
    const param: AllocParam = {
      bizAllocNo: formData.value.bizAllocNo.trim(),
      description: formData.value.description.trim() || undefined,
      finishMode: 'auto',
      groupNo,
      title: formData.value.title.trim(),
      tradeNo: orderInfo.value.tradeNo,
    };
    confirm({
      content: $t('payment.order.alloc.groupConfirmContent', {
        amount: groupTotalYuan.value.toFixed(2),
        name: selectedGroup.value?.name || groupNo,
      }),
      onOk() {
        loading.value = true;
        return AllocOrderApi.create(param)
          .then(() => {
            message.success($t('payment.order.action.allocSuccess'));
            visible.value = false;
            emit('success');
          })
          .finally(() => {
            loading.value = false;
          });
      },
      title: $t('payment.order.action.allocConfirmTitle'),
    });
  }

  function handleClose() {
    visible.value = false;
    orderInfo.value = {};
    selectedGroupNo.value = undefined;
    selectedGroup.value = undefined;
    groupMembers.value = [];
    formData.value = { bizAllocNo: '', description: '', receivers: [], title: '' };
  }

  defineExpose({ open });
</script>

<template>
  <a-drawer
    v-model:open="visible"
    :title="$t('payment.order.action.allocDrawerTitle')"
    :default-size="720"
    @close="handleClose"
  >
    <a-spin :spinning="fetching">
      <!-- 非分账产品: 顶部错误提示并禁用提交(后端同时拦截) -->
      <div v-if="unsupportedProduct" class="mb-4">
        <a-alert type="error" show-icon :message="$t('payment.order.alloc.unsupportedProduct')" />
      </div>

      <!-- 分账资金提示 -->
      <div class="mb-4">
        <a-alert type="info" show-icon :message="$t('payment.order.action.allocTip')" />
      </div>

      <!-- 订单信息(只读) -->
      <div class="mb-4">
        <a-descriptions :column="1" size="small" bordered>
          <a-descriptions-item :label="$t('payment.order.field.tradeNo')">
            <span class="break-all font-mono text-sm">{{ orderInfo.tradeNo || '-' }}</span>
          </a-descriptions-item>
          <!-- 可分金额: 单次分账即该笔资金可拆分的基数 -->
          <a-descriptions-item :label="$t('payment.order.alloc.availableAmount')">
            <span class="font-semibold text-orange-600">¥{{ orderAmountYuan.toFixed(2) }}</span>
          </a-descriptions-item>
        </a-descriptions>
      </div>

      <a-form layout="vertical">
        <a-form-item :label="$t('payment.order.action.allocBizAllocNoLabel')" required>
          <a-input
            v-model:value="formData.bizAllocNo"
            :placeholder="$t('payment.order.action.allocBizAllocNoPlaceholder')"
            allow-clear
          />
        </a-form-item>
        <!-- 分账标题必输(后端 @NotBlank 同步约束) -->
        <a-form-item :label="$t('payment.order.action.allocTitleLabel')" required>
          <a-input
            v-model:value="formData.title"
            :placeholder="$t('payment.order.action.allocTitlePlaceholder')"
            allow-clear
          />
        </a-form-item>
        <a-form-item :label="$t('payment.order.action.allocDescLabel')">
          <a-textarea
            v-model:value="formData.description"
            :rows="2"
            :placeholder="$t('payment.order.action.allocDescPlaceholder')"
          />
        </a-form-item>

        <!-- 分账方式: 按接收方金额(手填/选已报备) / 按分账组(只传组号, 后端按比例拆分) -->
        <a-divider orientation="left" plain>{{ $t('payment.order.alloc.modeLabel') }}</a-divider>
        <a-form-item class="!mb-4">
          <a-radio-group v-model:value="allocMode" button-style="solid">
            <a-radio-button value="receivers">{{ $t('payment.order.alloc.modeReceivers') }}</a-radio-button>
            <a-radio-button value="group">{{ $t('payment.order.alloc.modeGroup') }}</a-radio-button>
          </a-radio-group>
          <div class="mt-1 text-xs text-muted-foreground">{{ $t('payment.order.alloc.modeHint') }}</div>
        </a-form-item>

        <template v-if="allocMode === 'group'">
          <a-form-item :label="$t('payment.order.alloc.groupLabel')" required class="!mb-4">
            <AllocGroupSelect
              v-model="selectedGroupNo"
              :channel-mch-no="orderInfo.channelMchNo"
              :loader="loadAllocGroupOptions"
              @change="handleGroupChange"
            />
            <div class="mt-1 text-xs text-muted-foreground">{{ $t('payment.order.alloc.groupHint') }}</div>
          </a-form-item>

          <a-spin :spinning="groupLoading">
            <div v-if="selectedGroup" class="rounded-lg bg-background p-3">
              <div class="mb-2 text-sm font-medium">{{ $t('payment.order.alloc.groupPreviewTitle') }}</div>
              <vxe-table :data="groupMembers" size="small" :row-config="{ keyField: 'id' }">
                <vxe-column type="seq" :title="$t('common.seq')" width="60" align="center" />
                <vxe-column
                  field="receiverAccount"
                  :title="$t('payment.order.field.receiverAccount')"
                  :min-width="200"
                  show-overflow
                >
                  <template #default="{ row }">
                    <div>{{ row.receiverName || row.receiverAccount || '-' }}</div>
                    <div class="text-xs text-muted-foreground">
                      {{ receiverTypeText(row.receiverType) }}
                      <span v-if="row.receiverName && row.receiverAccount">| {{ row.receiverAccount }}</span>
                    </div>
                  </template>
                </vxe-column>
                <vxe-column field="ratio" :title="$t('payment.order.alloc.ratioLabel')" :min-width="100" align="center">
                  <template #default="{ row }">{{ formatRatioPercent(row.ratio) }}</template>
                </vxe-column>
                <vxe-column
                  field="amount"
                  :title="$t('payment.order.alloc.groupMemberAmount')"
                  :min-width="120"
                  align="right"
                >
                  <template #default="{ row }">
                    {{ (calcAllocAmount(orderInfo.amount ?? 0, row.ratio) / 100).toFixed(2) }}
                  </template>
                </vxe-column>
              </vxe-table>
              <div v-if="groupMembers.length === 0" class="py-3 text-center text-xs text-muted-foreground">
                {{ $t('payment.order.alloc.groupPreviewEmpty') }}
              </div>
              <div class="mt-3 flex items-center justify-between rounded-lg bg-muted p-3">
                <span class="text-sm text-muted-foreground">{{ $t('payment.order.alloc.groupTotal') }}</span>
                <span class="text-lg font-semibold">¥{{ groupTotalYuan.toFixed(2) }}</span>
              </div>
            </div>
          </a-spin>
        </template>

        <template v-else>
          <!-- 分账接收方动态表单(手填账号或选择已报备接收方) -->
          <a-divider orientation="left" plain>{{ $t('payment.order.action.allocReceiverSection') }}</a-divider>

          <div v-for="(receiver, index) in formData.receivers" :key="index" class="mb-3 rounded-lg bg-background p-3">
            <div class="mb-2 flex items-center justify-between">
              <span class="text-xs text-muted-foreground">#{{ index + 1 }}</span>
              <a-button
                v-if="formData.receivers.length > 1"
                type="link"
                size="small"
                danger
                @click="removeReceiver(index)"
              >
                {{ $t('common.delete') }}
              </a-button>
            </div>
            <!-- 已报备接收方选择(选中后回填并锁定类型与账号, 清空恢复手输) -->
            <a-form-item :label="$t('payment.order.alloc.selectReportedReceiver')" class="!mb-2">
              <AllocReceiverSelect
                v-model="receiver.receiverId"
                :channel-mch-no="orderInfo.channelMchNo"
                :loader="loadAllocReceiverOptions"
                :product="orderInfo.product"
                @change="handleReceiverPick(receiver, $event)"
              />
            </a-form-item>
            <div v-if="receiver.reported" class="mb-2 text-xs text-muted-foreground">
              {{ $t('payment.order.alloc.reportedLockHint') }}
            </div>
            <a-form-item :label="$t('payment.order.action.allocReceiverTypeLabel')" class="!mb-2">
              <a-select
                v-model:value="receiver.receiverType"
                :disabled="receiver.reported"
                :options="receiverTypeOptions"
                :placeholder="$t('payment.order.action.allocReceiverTypePlaceholder')"
              />
            </a-form-item>
            <a-form-item :label="$t('payment.order.action.allocReceiverAccountLabel')" class="!mb-2">
              <a-input
                v-model:value="receiver.receiverAccount"
                :disabled="receiver.reported"
                :placeholder="accountPlaceholder(receiver.receiverType)"
                allow-clear
              />
              <!-- 手输账号未在平台报备, 仅提示不阻断 -->
              <div v-if="!receiver.reported && receiver.receiverAccount.trim()" class="mt-1 text-xs text-orange-600">
                {{ $t('payment.order.alloc.unreportedWarning') }}
              </div>
            </a-form-item>
            <!-- 姓名仅个人 openid 类型需要(微信/抖音要求明文实名; 商户号/支付宝类型通道不使用, 不展示) -->
            <a-form-item
              v-if="needName(receiver.receiverType)"
              :label="$t('payment.order.action.allocReceiverNameLabel')"
              class="!mb-2"
              required
            >
              <a-input
                v-model:value="receiver.receiverName"
                :placeholder="$t('payment.order.action.allocReceiverNamePlaceholder')"
                allow-clear
              />
            </a-form-item>
            <a-form-item :label="$t('payment.order.action.allocAmountLabel')" class="!mb-0">
              <a-input-number
                v-model:value="receiver.amount"
                class="!w-full"
                :min="0.01"
                :precision="2"
                :step="0.01"
                :placeholder="$t('payment.order.action.allocAmountPlaceholder')"
              />
            </a-form-item>
          </div>

          <a-button type="dashed" block :disabled="receiverLimitReached" @click="addReceiver">
            + {{ $t('payment.order.action.allocAddReceiver') }}
          </a-button>
          <div v-if="receiverLimitReached" class="mt-2 text-xs text-muted-foreground">
            {{ $t('payment.order.alloc.maxReceivers', { max: MAX_RECEIVERS }) }}
          </div>

          <!-- 合计金额(超出可分金额时红色提示) -->
          <div
            class="mt-4 flex items-center justify-between rounded-lg p-3"
            :class="totalExceed ? 'bg-red-50 dark:bg-red-500/10' : 'bg-background'"
          >
            <span class="text-sm text-muted-foreground">{{ $t('payment.order.action.allocTotalLabel') }}</span>
            <span class="text-lg font-semibold" :class="totalExceed ? 'text-red-600' : ''">
              ¥{{ totalYuan.toFixed(2) }} / ¥{{ orderAmountYuan.toFixed(2) }}
            </span>
          </div>
        </template>
      </a-form>
    </a-spin>

    <template #footer>
      <div class="flex justify-end gap-2">
        <a-button @click="handleClose">{{ $t('common.cancel') }}</a-button>
        <a-button type="primary" :disabled="unsupportedProduct" :loading="loading" @click="submit">
          {{ $t('payment.order.action.alloc') }}
        </a-button>
      </div>
    </template>
  </a-drawer>
</template>
