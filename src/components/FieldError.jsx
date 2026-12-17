import React from 'react';

/**
 * Lỗi validation của một ô nhập, lấy từ ApiError.fields (BE đã dịch theo Accept-Language).
 * Dùng: <FieldError name="email" errors={fieldErrors} />
 */
export function FieldError({ name, errors }) {
  const message = errors?.[name];
  if (!message) return null;
  return (
    <small className="field-error" role="alert" id={`${name}-error`}>
      {message}
    </small>
  );
}

/** Props aria cho ô nhập đang có lỗi. */
export function fieldErrorProps(name, errors) {
  return errors?.[name]
    ? { 'aria-invalid': true, 'aria-describedby': `${name}-error`, className: 'has-error' }
    : {};
}
