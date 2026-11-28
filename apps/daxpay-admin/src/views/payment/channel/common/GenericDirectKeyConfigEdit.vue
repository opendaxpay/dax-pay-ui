<script lang="ts" setup>
  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { createDirectChannelApi } from '#/api/payment/channel/common/direct-channel.api';
  import { PayProductApi } from '#/api/payment/masterdata/product.api';
  import { PermCodes } from '#/constants/perm-codes';
  import { useFormEdit } from '#/hooks/useFormEdit';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import { readFileAsText } from '#/utils/file';

  import { type DirectChannelField, getDirectChannelSchema } from './directChannelSchema';

  /**
   * 直连通道商户密钥配置抽屉(schema 驱动)
   *
   * 字段与接口全部取自 directChannelSchema: 身份/密钥字段声明一致, 接口路径由 schema.apiUrls 覆盖,
   * 未覆盖的通道走 `/admin/{channel}/direct-channel-merchant/{find|save}-key-config`。
   * 保存时只提交发生变化的字段, 已配置的敏感字段留空表示不修改(与通用建档第二步同口径)。
   */
  defineOptions({ name: 'GenericDirectKeyConfigEdit' });

  const props = defineProps<{
    /** 通道编码(兜底, schema 未声明 channel 时使用) */
    channel?: string;
    /** 产品编码(决定 schema 字段与接口路径) */
    product: string;
  }>();

  const emit = defineEmits<{
    (e: 'saved'): void;
  }>();

  const { labelCol, wrapperCol, confirmLoading, visible, handleCancel } = useFormEdit();
  const { message } = useMessage();
  const { hasPermission } = usePermission();

  /** 是否可编辑(密钥挂通道商户维度, 与通道商户管理权限同口径) */
  const canEdit = computed(() => hasPermission(PermCodes.Channel.Merchant.MANAGE));

  /** 当前产品的建档 schema(身份/密钥字段与接口路径) */
  const schema = computed(() => getDirectChannelSchema(props.product));

  const channelMchNo = ref('');
  // 生效环境(决定密钥行定位): 取产品配置的 activeEnv, 与建档时写入的 sandbox 一致
  const sandbox = ref(false);
  const formRef = ref();
  const form = ref<Record<string, any>>({});
  // 密钥配置回读快照: 用于"仅提交变更字段", 避免把回显的脱敏值重复写回
  const raw = ref<Record<string, any>>({});

  /** 抽屉标题(国际化: 密钥配置) */
  const drawerTitle = $t('payment.constant.product.productConsole.cardKeyConfig');

  /** 密钥字段必填规则: 仅首次配置(快照为空)时校验, 已配置字段留空表示不修改 */
  const rules = computed(() => {
    const result: Record<string, any[]> = {};
    for (const field of schema.value?.keyFields || []) {
      if (field.required && !raw.value[field.field]) {
        result[field.field] = [
          {
            required: true,
            message: $t('payment.constant.product.productConsole.fieldRequired', {
              field: $t(field.labelKey),
            }),
          },
        ];
      }
    }
    return result;
  });

  /** 沙箱参数: 单环境密钥表的通道不携带 sandbox(避免后端按不存在的列定位) */
  function sandboxParam(): Record<string, any> {
    return schema.value?.sandboxScoped === false ? {} : { sandbox: sandbox.value };
  }

  /** 打开抽屉并加载当前通道商户的密钥配置 */
  function open(mchChannelNo: string) {
    channelMchNo.value = mchChannelNo;
    visible.value = true;
    form.value = {};
    raw.value = {};
    loadProduct();
    loadConfig();
  }

  /** 加载产品详情: 取生效环境(决定密钥记录定位) */
  function loadProduct() {
    if (!props.product) return;
    PayProductApi.findByCode(props.product)
      .then(({ data }) => {
        sandbox.value = data?.activeEnv === 'sandbox';
      })
      .catch(() => {
        sandbox.value = false;
      });
  }

  /** 回读密钥配置(记录不存在时后端会创建默认行) */
  async function loadConfig() {
    if (!schema.value) return;
    confirmLoading.value = true;
    try {
      const api = createDirectChannelApi(schema.value.channel || props.channel || '', schema.value.apiUrls);
      const { data } = await api.findKeyConfig({
        channelMchNo: channelMchNo.value,
        ...sandboxParam(),
      });
      raw.value = { ...data };
      form.value = pickKeyFields(data || {});
    } catch {
      // 回读失败按空快照继续, 允许重新录入
      raw.value = {};
      form.value = pickKeyFields({});
    } finally {
      confirmLoading.value = false;
    }
  }

  /** 从回读结果中挑出 schema 声明的密钥字段 */
  function pickKeyFields(data: Record<string, any>): Record<string, any> {
    const result: Record<string, any> = {};
    for (const field of schema.value?.keyFields || []) {
      result[field.field] = data?.[field.field] ?? '';
    }
    return result;
  }

  /** 证书/密钥文件读取为文本填入表单(文件不上传, 仅取内容后随表单提交) */
  function handleUpload(info: any, field: DirectChannelField) {
    const file = info?.file;
    if (!file) return;
    readFileAsText(file).then((content) => {
      form.value[field.field] = content;
      message.success($t('components.upload.uploadSuccess', { name: file.name }));
    });
  }

  /** 保存密钥(仅提交发生变化的字段) */
  function handleSave() {
    formRef.value
      ?.validate()
      .then(async () => {
        if (!schema.value) return;
        confirmLoading.value = true;
        try {
          const api = createDirectChannelApi(schema.value.channel || props.channel || '', schema.value.apiUrls);
          const payload: Record<string, any> = {
            channelMchNo: channelMchNo.value,
            ...sandboxParam(),
          };
          let changed = 0;
          for (const field of schema.value.keyFields) {
            const value = form.value[field.field];
            if (value === undefined || value === null || String(value).trim() === '') {
              continue;
            }
            if (value !== raw.value[field.field]) {
              payload[field.field] = value;
              changed += 1;
            }
          }
          if (changed === 0) {
            // 无变更时不发请求
            message.warning($t('payment.constant.product.productConsole.noKeyChange'));
            handleCancel();
            return;
          }
          await api.saveKeyConfig(payload);
          message.success($t('common.saveSuccess'));
          emit('saved');
          handleCancel();
        } finally {
          confirmLoading.value = false;
        }
      })
      .catch(() => {});
  }

  defineExpose({ open });
</script>

<template>
  <a-drawer
    v-model:open="visible"
    :title="drawerTitle"
    size="large"
    :styles="{ footer: { textAlign: 'right' } }"
    :mask-closable="false"
    destroy-on-hidden
    @close="handleCancel"
  >
    <a-spin :spinning="confirmLoading">
      <!-- 未登记 schema 的通道: 兜底提示(正常不会出现) -->
      <a-empty v-if="!schema" :description="$t('payment.merchant.channelMerchant.detailNotSupportYet')" />

      <template v-else>
        <a-alert
          type="info"
          show-icon
          class="mb-4"
          :message="$t('payment.constant.product.productConsole.keyStepTitle')"
          :description="$t('payment.constant.product.productConsole.keyStepTip')"
        />
        <a-form
          ref="formRef"
          :model="form"
          :rules="rules"
          :label-col="labelCol"
          :wrapper-col="wrapperCol"
          :validate-trigger="['blur', 'change']"
        >
          <a-form-item
            v-for="field in schema.keyFields"
            :key="field.field"
            :label="$t(field.labelKey)"
            :name="field.field"
          >
            <!-- 密码类字段 -->
            <a-input-password
              v-if="field.type === 'password'"
              v-model:value="form[field.field]"
              :disabled="!canEdit"
              :placeholder="
                $t('payment.constant.product.productConsole.inputPlaceholder', { field: $t(field.labelKey) })
              "
            />
            <!-- 文本域/证书内容(支持粘贴) -->
            <a-textarea
              v-else-if="field.type === 'textarea' || field.type === 'upload'"
              v-model:value="form[field.field]"
              :auto-size="{ minRows: 3, maxRows: 8 }"
              :disabled="!canEdit"
              :placeholder="$t('payment.constant.product.productConsole.uploadOrPaste')"
            />
            <!-- 普通文本 -->
            <a-input
              v-else
              v-model:value="form[field.field]"
              :disabled="!canEdit"
              :placeholder="
                $t('payment.constant.product.productConsole.inputPlaceholder', { field: $t(field.labelKey) })
              "
            />
            <!-- 证书/密钥文件读取为文本 -->
            <div v-if="field.type === 'upload' && canEdit" class="mt-2">
              <a-upload
                :multiple="false"
                :show-upload-list="false"
                accept=".pem,.cer,.crt,.pfx,.key,.txt"
                :before-upload="() => false"
                @change="(info: any) => handleUpload(info, field)"
              >
                <a-button size="small">
                  <template #icon>
                    <IconifyIcon icon="ant-design:upload-outlined" />
                  </template>
                  {{ $t('payment.constant.product.productConsole.uploadFile') }}
                </a-button>
              </a-upload>
            </div>
          </a-form-item>
        </a-form>
      </template>
    </a-spin>

    <template #footer>
      <a-button @click="handleCancel">{{ $t('common.cancel') }}</a-button>
      <a-button v-if="canEdit && schema" type="primary" :loading="confirmLoading" @click="handleSave">
        {{ $t('common.save') }}
      </a-button>
    </template>
  </a-drawer>
</template>
