<script lang="ts" setup>
  import type { AllocReceiverOptionItem, AllocReceiverOptionQuery } from '../alloc-receiver-select';
  import type { AllocGroupApiAdapter, AllocGroupMemberResult, AllocGroupResult } from './types';

  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { useMessage } from '../../hooks/useMessage';
  import { percentToRatio, ratioToPercent } from '../../utils/alloc-ratio';
  import { AllocReceiverSelect } from '../alloc-receiver-select';
  import { NameNoCell } from '../name-no-cell';

  defineOptions({ name: 'AllocGroupMemberDrawer' });

  /**
   * 分账组成员配置抽屉(全量覆盖保存)
   *
   * 成员按「已报备接收方 + 分账比例」维护: 比例后端存万分比整数, 本抽屉按百分比录入与展示
   * (12.34% ↔ 1234), 最多 2 位小数; 底部实时合计, 超过 100% 禁止保存;
   * 保存走 members-save 全量覆盖(空集合即清空), 与一步创建抽屉的编辑路径同口径。
   * readonly 模式下仅查看成员与合计, 隐藏添加区、比例输入与移除。
   */
  const props = withDefaults(
    defineProps<{
      /** 分账组接口适配器(各端注入) */
      adapter: AllocGroupApiAdapter;
      /** 只读模式(运营端全局台账): 隐藏添加区、比例编辑与移除, 仅查看成员与合计 */
      readonly?: boolean;
    }>(),
    { readonly: false },
  );

  const emit = defineEmits<{
    /** 成员或合计变化(列表页刷新成员数/比例合计) */
    changed: [];
  }>();

  const { confirm, message } = useMessage();

  /** 绑定状态标签色(文案走 payment.allocGroup.bindStatus.*) */
  const BIND_STATUS_COLOR: Record<string, string> = {
    bound: 'green',
    fail: 'red',
    unbound: 'orange',
  };

  /** 成员编辑行(ratio 为后端万分比, percent 为界面百分比) */
  interface MemberRow extends AllocGroupMemberResult {
    /** 界面百分比(回显值) */
    percent?: number;
  }

  const visible = ref(false);
  const loading = ref(false);
  const saving = ref(false);
  const group = ref<AllocGroupResult>({});
  const members = ref<MemberRow[]>([]);
  /** 成员草稿是否有未保存改动(无改动时保存按钮禁用) */
  const dirty = ref(false);

  // 添加成员表单
  const addReceiverRefId = ref<string>();
  const addPercent = ref<number>();
  /** 最近一次从下拉选中的接收方(添加草稿行时回填名称/类型/账号) */
  const lastPickedReceiver = ref<AllocReceiverOptionItem>();

  /** 展示用的组标题 */
  const groupTitle = computed(() => group.value.name || group.value.groupNo || '');

  /** 已报备接收方下拉所需支付产品(由分组所属通道商户反解, 空则不发请求) */
  const receiverProduct = ref<string>();

  /** 当前成员中已使用的接收方引用(已在组内的不可重复添加) */
  const usedReceiverIds = computed(() =>
    members.value.map((item) => item.receiverRefId).filter((id): id is string => !!id),
  );

  /** 成员比例合计(百分比) */
  const totalPercent = computed(() =>
    Number(members.value.reduce((sum, item) => sum + (item.percent ?? 0), 0).toFixed(2)),
  );

  /** 合计是否超出 100% */
  const totalExceed = computed(() => totalPercent.value > 100);

  /** 是否存在比例 <=0 的行 */
  const hasInvalidRow = computed(() => members.value.some((item) => !(Number(item.percent) > 0)));

  /** 保存按钮可用条件(有改动, 非空, 比例合法且合计不超 100%) */
  const canSave = computed(
    () =>
      !props.readonly &&
      dirty.value &&
      !saving.value &&
      !loading.value &&
      members.value.length > 0 &&
      !totalExceed.value &&
      !hasInvalidRow.value,
  );

  /**
   * 接收方下拉加载器: 过滤掉已在本组内的接收方(已在组内的不可重复添加)
   */
  function loadSelectableReceivers(query: AllocReceiverOptionQuery) {
    return props.adapter.loadReceiverOptions(query).then((res) => ({
      records: (res.records ?? []).filter((item) => !item.id || !usedReceiverIds.value.includes(item.id)),
      total: res.total,
    }));
  }

  /** 接收方类型展示名 */
  function typeText(type?: string): string {
    return type ? $t(`payment.allocGroup.receiverType.${type}`) : '-';
  }

  /** 绑定状态标签色 */
  function statusColor(status?: string): string {
    return (status && BIND_STATUS_COLOR[status]) || 'default';
  }

  /** 绑定状态展示名 */
  function statusText(status?: string): string {
    return status ? $t(`payment.allocGroup.bindStatus.${status}`) : '-';
  }

  /**
   * 加载成员列表(万分比转百分比回显, 清空脏标记)
   */
  function loadMembers() {
    const groupNo = group.value.groupNo;
    if (!groupNo) {
      members.value = [];
      dirty.value = false;
      return Promise.resolve();
    }
    loading.value = true;
    return props.adapter
      .memberList(groupNo)
      .then((list) => {
        members.value = (list || []).map<MemberRow>((item) => ({
          ...item,
          percent: ratioToPercent(item.ratio),
        }));
        dirty.value = false;
      })
      .catch(() => {
        members.value = [];
        dirty.value = false;
      })
      .finally(() => {
        loading.value = false;
      });
  }

  /**
   * 打开抽屉(按组的通道商户反解支付产品, 供接收方下拉分派端点)
   */
  async function open(row: AllocGroupResult, product?: string) {
    group.value = row;
    receiverProduct.value = product;
    addReceiverRefId.value = undefined;
    addPercent.value = undefined;
    visible.value = true;
    await loadMembers();
  }

  /**
   * 比例输入变更(标记未保存; 超 100% 只红字提示, 保存时拦截)
   */
  function handlePercentChange() {
    dirty.value = true;
  }

  /**
   * 添加成员到草稿(先在组内查重, 再校验比例与合计上限; 统一由保存全量提交)
   */
  function handleAddMember() {
    if (!addReceiverRefId.value) {
      message.warning($t('payment.allocGroup.message.selectReceiver'));
      return;
    }
    if (addPercent.value === undefined || addPercent.value <= 0) {
      message.warning($t('payment.allocGroup.message.ratioRequired'));
      return;
    }
    if (usedReceiverIds.value.includes(addReceiverRefId.value)) {
      message.warning($t('payment.allocGroup.message.receiverDuplicate'));
      return;
    }
    if (Number(totalPercent.value + addPercent.value) > 100) {
      message.warning($t('payment.allocGroup.message.totalExceed'));
      return;
    }
    const picked = lastPickedReceiver.value;
    const receiverRefId = addReceiverRefId.value;
    members.value = [
      ...members.value,
      {
        bindStatus: 'bound',
        channelAppId: picked?.id === receiverRefId ? picked.channelAppId : undefined,
        percent: addPercent.value,
        receiverAccount: (picked?.id === receiverRefId ? picked.receiverAccount : undefined) || receiverRefId,
        receiverName: picked?.id === receiverRefId ? picked.receiverName : undefined,
        receiverRefId,
        receiverType: picked?.id === receiverRefId ? picked.receiverType : undefined,
      },
    ];
    addReceiverRefId.value = undefined;
    addPercent.value = undefined;
    lastPickedReceiver.value = undefined;
    dirty.value = true;
  }

  /**
   * 选择已报备接收方(已在组内时提示并清空, 避免重复添加)
   */
  function handleReceiverPick(item?: AllocReceiverOptionItem) {
    if (item?.id && usedReceiverIds.value.includes(item.id)) {
      message.warning($t('payment.allocGroup.message.receiverDuplicate'));
      addReceiverRefId.value = undefined;
      lastPickedReceiver.value = undefined;
      return;
    }
    // 选中即缓存候选, 添加草稿行时直接回填展示字段
    lastPickedReceiver.value = item;
  }

  /**
   * 移除成员草稿行(未保存, 直接移出)
   */
  function handleRemove(row: MemberRow) {
    members.value = members.value.filter((item) => item !== row);
    dirty.value = true;
  }

  /**
   * 保存成员(全量覆盖: 提交的集合即该组最终保留的成员)
   */
  function handleSave() {
    if (props.readonly || !dirty.value) {
      return;
    }
    const id = group.value.id;
    if (!id) {
      message.warning($t('payment.allocGroup.message.missingGroupId'));
      return;
    }
    if (members.value.length === 0) {
      message.warning($t('payment.allocGroup.message.memberEmpty'));
      return;
    }
    if (totalExceed.value) {
      message.warning($t('payment.allocGroup.message.totalExceed'));
      return;
    }
    if (hasInvalidRow.value) {
      message.warning($t('payment.allocGroup.message.invalidRatio'));
      return;
    }
    if (members.value.some((row) => !row.receiverRefId)) {
      message.warning($t('payment.allocGroup.message.missingReceiver'));
      return;
    }
    if (members.value.some((row) => row.bindStatus !== 'bound')) {
      message.warning($t('payment.allocGroup.message.unboundMembers'));
      return;
    }
    // receiverRefId 缺失已在上方拦截, 此处断言非空以满足后端成员参数类型
    const rows = members.value.map((row) => ({
      ratio: percentToRatio(row.percent) ?? 0,
      receiverRefId: row.receiverRefId as string,
    }));
    confirm({
      title: $t('payment.allocGroup.confirm.membersSaveTitle'),
      content: $t('payment.allocGroup.confirm.membersSaveContent', { count: rows.length }),
      okText: $t('payment.allocGroup.action.saveMembers'),
      cancelText: $t('payment.allocGroup.action.cancel'),
      onOk() {
        saving.value = true;
        return props.adapter
          .membersSave({ id, members: rows })
          .then(() => {
            message.success($t('payment.allocGroup.message.membersSaveSuccess'));
            emit('changed');
            return loadMembers();
          })
          .finally(() => {
            saving.value = false;
          });
      },
    });
  }

  function handleClose() {
    visible.value = false;
    members.value = [];
    group.value = {};
    dirty.value = false;
    addReceiverRefId.value = undefined;
    addPercent.value = undefined;
    lastPickedReceiver.value = undefined;
  }

  defineExpose({ open });
</script>

<template>
  <div>
    <a-drawer
      v-model:open="visible"
      :default-size="960"
      resizable
      destroy-on-hidden
      :title="`${readonly ? $t('payment.allocGroup.members.viewTitle') : $t('payment.allocGroup.members.configTitle')} · ${groupTitle}`"
      @close="handleClose"
    >
      <a-spin :spinning="loading">
        <div class="mb-4 rounded-md bg-muted px-4 py-2 text-xs leading-5 text-muted-foreground">
          {{ readonly ? $t('payment.allocGroup.members.readonlyHint') : $t('payment.allocGroup.members.editableHint') }}
        </div>

        <div v-if="!readonly" class="mb-4 rounded-lg bg-background p-3">
          <div class="mb-3 text-sm font-medium">{{ $t('payment.allocGroup.members.addSection') }}</div>
          <div class="flex flex-wrap items-end gap-3">
            <div class="min-w-[320px] flex-1">
              <div class="mb-1 text-xs text-muted-foreground">{{ $t('payment.allocGroup.members.receiver') }}</div>
              <AllocReceiverSelect
                v-model="addReceiverRefId"
                :channel-mch-no="group.channelMchNo"
                :loader="loadSelectableReceivers"
                :mch-no="group.mchNo"
                :product="receiverProduct"
                @change="handleReceiverPick($event)"
              />
            </div>
            <div class="w-40">
              <div class="mb-1 text-xs text-muted-foreground">{{ $t('payment.allocGroup.members.ratio') }}</div>
              <a-input-number
                v-model:value="addPercent"
                class="w-full"
                :min="0.01"
                :max="100"
                :precision="2"
                :step="0.01"
                :placeholder="$t('payment.allocGroup.members.ratioPlaceholder')"
                addon-after="%"
              />
            </div>
            <a-button type="primary" @click="handleAddMember">
              {{ $t('payment.allocGroup.action.add') }}
            </a-button>
          </div>
          <div v-if="!receiverProduct" class="mt-2 text-xs text-orange-600">
            {{ $t('payment.allocGroup.form.receiverUnavailable') }}
          </div>
        </div>

        <vxe-table
          :data="members"
          :loading="loading"
          :row-config="{ keyField: 'receiverRefId' }"
          :empty-text="$t('payment.allocGroup.members.empty')"
          size="small"
        >
          <vxe-column type="seq" :title="$t('payment.allocGroup.column.seq')" width="60" align="center" />
          <vxe-column field="receiverName" :title="$t('payment.allocGroup.column.receiver')" :min-width="200" show-overflow>
            <template #default="{ row }">
              <NameNoCell :name="row.receiverName" :no="row.receiverAccount" />
            </template>
          </vxe-column>
          <vxe-column field="receiverType" :title="$t('payment.allocGroup.column.receiverType')" :min-width="120">
            <template #default="{ row }">{{ typeText(row.receiverType) }}</template>
          </vxe-column>
          <vxe-column field="channelAppId" :title="$t('payment.allocGroup.column.channelAppId')" :min-width="140" show-overflow>
            <template #default="{ row }">{{ row.channelAppId || '-' }}</template>
          </vxe-column>
          <vxe-column field="ratio" :title="$t('payment.allocGroup.column.ratio')" :min-width="140" align="center">
            <template #default="{ row }">
              <a-input-number
                v-if="!readonly"
                v-model:value="row.percent"
                class="w-full"
                :min="0"
                :max="100"
                :precision="2"
                :step="0.01"
                size="small"
                addon-after="%"
                @change="handlePercentChange"
              />
              <span v-else>{{ $t('payment.allocGroup.members.ratioText', { percent: row.percent ?? 0 }) }}</span>
            </template>
          </vxe-column>
          <vxe-column field="bindStatus" :title="$t('payment.allocGroup.column.bindStatus')" :min-width="100" align="center">
            <template #default="{ row }">
              <a-tag :color="statusColor(row.bindStatus)">{{ statusText(row.bindStatus) }}</a-tag>
            </template>
          </vxe-column>
          <vxe-column v-if="!readonly" fixed="right" :width="90" :show-overflow="false" :title="$t('payment.allocGroup.column.action')" align="center">
            <template #default="{ row }">
              <a-button type="link" size="small" danger @click="handleRemove(row)">
                {{ $t('payment.allocGroup.action.remove') }}
              </a-button>
            </template>
          </vxe-column>
        </vxe-table>

        <div
          class="mt-4 flex items-center justify-between rounded-lg p-3"
          :class="totalExceed ? 'bg-red-50 dark:bg-red-500/10' : 'bg-background'"
        >
          <span class="text-sm text-muted-foreground">
            {{ $t('payment.allocGroup.members.totalLabel', { count: members.length }) }}
          </span>
          <span class="text-lg font-semibold" :class="totalExceed ? 'text-red-600' : ''">
            {{ $t('payment.allocGroup.members.totalValue', { percent: totalPercent }) }}
          </span>
        </div>
        <div v-if="totalExceed" class="mt-2 text-xs text-red-600">
          {{ $t('payment.allocGroup.members.totalExceedHint') }}
        </div>
      </a-spin>

      <template #footer>
        <div class="flex w-full items-center justify-end gap-3">
          <a-button @click="handleClose">{{ $t('payment.allocGroup.action.close') }}</a-button>
          <a-button v-if="!readonly" type="primary" :disabled="!canSave" :loading="saving" @click="handleSave">
            {{ $t('payment.allocGroup.action.saveMembers') }}
          </a-button>
        </div>
      </template>
    </a-drawer>
  </div>
</template>
