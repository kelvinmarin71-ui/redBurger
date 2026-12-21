import { webhook } from '../server/clover.js'

export default {
  fetch(request: Request) {
    return webhook(request)
  },
}
