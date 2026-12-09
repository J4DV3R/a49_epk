/**
 * Codificación del correo para "Ver correo": la dirección nunca aparece escrita en el HTML ni en
 * el JSON-LD (contiene "a49rockband", que es el usuario de la otra banda A-49). El build guarda en
 * el botón la dirección invertida y en base64, sin "@" ni el usuario legibles, y el cliente la
 * compone al pulsar. No es cifrado: solo evita que el texto esté en la página.
 */
const ADDRESS = /^[\x21-\x7e]+@[\x21-\x7e]+$/;

export function encodeMail(address: string): string {
  if (!ADDRESS.test(address)) throw new Error('Dirección de correo no válida para "Ver correo"');
  return btoa([...address].reverse().join(''));
}

export function decodeMail(encoded: string): string {
  const address = [...atob(encoded)].reverse().join('');
  if (!ADDRESS.test(address)) throw new Error('Correo codificado no válido');
  return address;
}
