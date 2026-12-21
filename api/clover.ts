import { checkout } from '../server/clover.js'

export default {
  fetch(request: Request) {
    return checkout(request)
  },
}
